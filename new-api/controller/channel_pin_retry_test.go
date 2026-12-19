package controller

import (
	"errors"
	"fmt"
	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting"
	"github.com/QuantumNous/new-api/setting/config"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/QuantumNous/new-api/setting/perf_metrics_setting"
	"github.com/QuantumNous/new-api/setting/ratio_setting"
	"maps"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/relaykit/types"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestContentAuditChannelExclusionRetryBoundary(t *testing.T) {
	// These synthetic relays must not enter the process-wide model square metrics.
	metrics := config.GlobalConfig.Get("perf_metrics_setting").(*perf_metrics_setting.PerfMetricsSetting)
	previousMetrics := metrics.Enabled
	metrics.Enabled = false
	t.Cleanup(func() { metrics.Enabled = previousMetrics })
	for _, tc := range []struct {
		name        string
		excluded    []int
		firstFails  bool
		keyword     bool
		flagged     bool
		mode        string
		status      int
		audits      int64
		firstCalls  int64
		secondCalls int64
	}{
		{"excluded skips keyword and classifier", []int{41}, false, true, true, "preflight", 200, 0, 1, 0},
		{"ordinary keyword blocks before forwarding", nil, false, true, false, "preflight", 403, 0, 0, 0},
		{"excluded retry to ordinary preflight blocks and refunds", []int{41}, true, false, true, "preflight", 403, 1, 1, 0},
		{"excluded retry to ordinary shadow audits", []int{41}, true, false, false, "shadow", 200, 1, 1, 1},
		{"ordinary retry to excluded keeps completed review", []int{42}, true, false, false, "preflight", 200, 1, 1, 1},
		{"all excluded retries never audit", []int{41, 42}, true, false, true, "preflight", 200, 0, 1, 1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			user, token := setupResponsesWSRequestTest(t)
			previousPolicy := maps.Clone(model.CurrentRequestPolicy().Options)
			common.OptionMapRWMutex.Lock()
			previousOptions := common.OptionMap
			common.OptionMap = maps.Clone(previousPolicy)
			common.OptionMapRWMutex.Unlock()
			previousBatch, previousCount, previousLog := common.BatchUpdateEnabled, constant.CountToken, common.LogConsumeEnabled
			common.BatchUpdateEnabled, constant.CountToken, common.LogConsumeEnabled = false, false, true
			t.Cleanup(func() {
				require.NoError(t, model.UpdateRequestPolicyOptions(previousPolicy))
				common.OptionMapRWMutex.Lock()
				common.OptionMap = previousOptions
				common.OptionMapRWMutex.Unlock()
				common.BatchUpdateEnabled, constant.CountToken, common.LogConsumeEnabled = previousBatch, previousCount, previousLog
			})
			require.NoError(t, model.DB.AutoMigrate(&model.Channel{}, &model.Ability{}, &model.Option{}, &model.SystemTask{}, &model.AuditLog{}, &model.AbuseReview{}))
			require.NoError(t, model.LOG_DB.AutoMigrate(&model.Log{}))
			require.NoError(t, model.DB.Model(user).Updates(map[string]any{"quota": 100000, "setting": `{"billing_preference":"wallet_only"}`}).Error)
			require.NoError(t, model.DB.Model(token).Update("remain_quota", 100000).Error)
			previousModelPrices := ratio_setting.ModelPrice2JSONString()
			require.NoError(t, ratio_setting.UpdateModelPriceByJSONString(`{"audit-route-fixture":0.002}`))
			t.Cleanup(func() { require.NoError(t, ratio_setting.UpdateModelPriceByJSONString(previousModelPrices)) })
			var calls, first, second atomic.Int64
			auditor := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				calls.Add(1)
				confidence := 0.0
				category := "none"
				if tc.flagged {
					confidence = 1
					category = "credential_theft"
				}
				decision, _ := common.Marshal(map[string]any{"flagged": tc.flagged, "category": category, "confidence": confidence, "reason_code": "fixture", "action": "review"})
				wire, _ := common.Marshal(map[string]any{"choices": []any{map[string]any{"message": map[string]string{"content": string(decision)}}}})
				w.Header().Set("Content-Type", "application/json")
				_, _ = w.Write(wire)
			}))
			defer auditor.Close()
			t.Setenv("CONTENT_AUDIT_API_KEY", "synthetic-audit-key")
			excluded := tc.excluded
			if excluded == nil {
				excluded = []int{}
			}
			encoded, _ := common.Marshal(excluded)
			require.NoError(t, model.UpdateRequestPolicyOptions(map[string]string{"RetryTimes": "1", "AutomaticRetryStatusCodes": "503", "AutomaticDisableChannelEnabled": "false", "ContentAuditExcludedChannelIds": string(encoded), "ContentAuditMode": tc.mode, "ContentAuditProvider": "chat_completions", "ContentAuditPreflightScope": "all", "ContentAuditEndpoint": auditor.URL, "ContentAuditModel": "fixture", "ContentAuditSampleRate": "1", "ContentAuditTimeoutMs": "1000", "CheckSensitiveEnabled": fmt.Sprint(tc.keyword), "CheckSensitiveOnPromptEnabled": fmt.Sprint(tc.keyword), "SensitiveWords": "blocked-fixture"}))
			upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.Header.Get("Authorization") == "Bearer first" {
					first.Add(1)
					if tc.firstFails {
						w.WriteHeader(503)
						_, _ = w.Write([]byte(`{"error":{"message":"synthetic unavailable","type":"server_error"}}`))
						return
					}
				} else {
					second.Add(1)
				}
				w.Header().Set("Content-Type", "application/json")
				_, _ = w.Write([]byte(`{"id":"synthetic","object":"chat.completion","model":"audit-route-fixture","choices":[{"index":0,"message":{"role":"assistant","content":"ok"},"finish_reason":"stop"}],"usage":{"prompt_tokens":10,"completion_tokens":1,"total_tokens":11}}`))
			}))
			defer upstream.Close()
			for _, ch := range []model.Channel{{Id: 41, Name: "first", Key: "first", Type: 1, Status: 1, Models: "audit-route-fixture", Group: "default", Priority: common.GetPointer(int64(10)), BaseURL: &upstream.URL}, {Id: 42, Name: "second", Key: "second", Type: 1, Status: 1, Models: "audit-route-fixture", Group: "default", Priority: common.GetPointer(int64(0)), BaseURL: &upstream.URL}} {
				require.NoError(t, model.DB.Create(&ch).Error)
				require.NoError(t, ch.AddAbilities(model.DB))
			}
			service.InitHttpClient()
			engine := gin.New()
			engine.Use(middleware.BodyStorageCleanup())
			engine.POST("/v1/chat/completions", middleware.TokenAuth(), middleware.Distribute(), func(c *gin.Context) { Relay(c, types.RelayFormatOpenAI) })
			response := httptest.NewRecorder()
			request := httptest.NewRequest("POST", "/v1/chat/completions", strings.NewReader(`{"model":"audit-route-fixture","messages":[{"role":"user","content":"blocked-fixture"}]}`))
			request.Header.Set("Authorization", "Bearer sk-"+token.Key)
			request.Header.Set("Content-Type", "application/json")
			request.Header.Set("X-Channel-ID", "41")
			engine.ServeHTTP(response, request)
			require.Equal(t, tc.status, response.Code, response.Body.String())
			if tc.audits > 0 {
				require.Eventually(t, func() bool { return calls.Load() == tc.audits && service.ContentAuditHealthSnapshot().InFlight == 0 }, 2*time.Second, time.Millisecond)
			}
			assert.Equal(t, tc.audits, calls.Load())
			assert.Equal(t, tc.firstCalls, first.Load())
			assert.Equal(t, tc.secondCalls, second.Load())
			if tc.status == 403 {
				require.Eventually(t, func() bool {
					var stored model.User
					return model.DB.First(&stored, user.Id).Error == nil && stored.Quota == 100000
				}, 2*time.Second, time.Millisecond, "a blocked fallback finishes its asynchronous refund")
			}
		})
	}
}

func TestShouldRetryHonorsPinRetryMode(t *testing.T) {
	openaiErr := types.NewOpenAIError(errors.New("upstream"), types.ErrorCodeBadResponseStatusCode, http.StatusInternalServerError)

	c := newPinRetryContext()
	assert.True(t, service.ShouldRetryRelayError(c, openaiErr, 1))

	origin := newPinRetryContext()
	service.GetChannelConstraints(origin).AddPin(dto.ChannelPin{
		ChannelId: 2,
		Source:    dto.PinSourceOriginTask,
		Rank:      dto.PinRankOriginTask,
		RetryMode: dto.PinRetrySameChannel,
	})
	assert.True(t, service.ShouldRetryRelayError(origin, openaiErr, 1), "origin pin retries on the same channel")

	token := newPinRetryContext()
	service.GetChannelConstraints(token).AddPin(dto.ChannelPin{
		ChannelId: 1,
		Source:    dto.PinSourceToken,
		Rank:      dto.PinRankToken,
		RetryMode: dto.PinRetrySingleAttempt,
	})
	assert.Equal(t, service.PolicyDecision{Action: "stop", Reason: "pinned_channel", Source: "channel_constraint"}, service.DecideRelayRetry(token, openaiErr, 1), "token pin suppresses retry")
}

func TestShouldRetryTaskRelayHonorsPinRetryMode(t *testing.T) {
	taskErr := &dto.TaskError{StatusCode: http.StatusInternalServerError}

	c := newPinRetryContext()
	assert.Equal(t, "retry", decideTaskRetry(c, taskErr, 1).Action)

	origin := newPinRetryContext()
	service.GetChannelConstraints(origin).AddPin(dto.ChannelPin{
		ChannelId: 2,
		Source:    dto.PinSourceOriginTask,
		Rank:      dto.PinRankOriginTask,
		RetryMode: dto.PinRetrySameChannel,
	})
	assert.Equal(t, "retry", decideTaskRetry(origin, taskErr, 1).Action)

	token := newPinRetryContext()
	service.GetChannelConstraints(token).AddPin(dto.ChannelPin{
		ChannelId: 1,
		Source:    dto.PinSourceToken,
		Rank:      dto.PinRankToken,
		RetryMode: dto.PinRetrySingleAttempt,
	})
	assert.Equal(t, service.PolicyDecision{Action: "stop", Reason: "pinned_channel", Source: "channel_constraint"}, decideTaskRetry(token, taskErr, 1))
}

func TestSameChannelPinsMergeToStricterRetryMode(t *testing.T) {
	c := newPinRetryContext()
	constraints := service.GetChannelConstraints(c)
	constraints.AddPin(dto.ChannelPin{
		ChannelId: 7,
		Source:    dto.PinSourceOriginTask,
		Rank:      dto.PinRankOriginTask,
		RetryMode: dto.PinRetrySameChannel,
	})
	constraints.AddPin(dto.ChannelPin{
		ChannelId: 7,
		Source:    dto.PinSourceToken,
		Rank:      dto.PinRankToken,
		RetryMode: dto.PinRetrySingleAttempt,
	})
	pin, found, overridden := constraints.ResolvedPin()
	require.True(t, found)
	assert.Equal(t, 7, pin.ChannelId)
	assert.Equal(t, dto.PinRetrySingleAttempt, pin.RetryMode)
	assert.Empty(t, overridden)
	assert.False(t, service.ShouldRetryRelayError(c, types.NewOpenAIError(errors.New("upstream"), types.ErrorCodeBadResponseStatusCode, http.StatusInternalServerError), 1))
}

func newPinRetryContext() *gin.Context {
	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	c.Request = httptest.NewRequest(http.MethodPost, "/v1/chat/completions", nil)
	return c
}

func TestRequestPolicyConfigReturnsSettingsWithoutMigration(t *testing.T) {
	recorder := httptest.NewRecorder()
	ctx, _ := gin.CreateTestContext(recorder)
	GetRequestPolicy(ctx)
	assert.Equal(t, http.StatusOK, recorder.Code)
	var response struct {
		Success bool           `json:"success"`
		Data    map[string]any `json:"data"`
	}
	require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &response))
	assert.True(t, response.Success)
	assert.Contains(t, response.Data, "options")
	assert.NotContains(t, response.Data, "migration")
	assert.NotContains(t, response.Data, "differences")
}

func TestChannelAffinityRetryPriorities(t *testing.T) {
	for _, dialect := range []struct{ kind, env string }{{"sqlite", ""}, {"mysql", "TEST_MYSQL_DSN"}, {"postgres", "TEST_POSTGRES_DSN"}} {
		t.Run(dialect.kind, func(t *testing.T) {
			dsn := ""
			if dialect.env != "" {
				dsn = os.Getenv(dialect.env)
				if dsn == "" {
					t.Skipf("%s not configured", dialect.env)
				}
			}
			db := modelManagementDB(t, dialect.kind, dsn)
			previousRetryTimes := common.RetryTimes
			previousGroups := setting.UserUsableGroups2JSONString()
			previousMaxGroups := setting.GetMaxTokenAutoGroups()
			affinity := operation_setting.GetChannelAffinitySetting()
			previousAffinity := *affinity
			t.Cleanup(func() {
				common.RetryTimes = previousRetryTimes
				*affinity = previousAffinity
				require.NoError(t, setting.UpdateUserUsableGroupsByJSONString(previousGroups))
				require.NoError(t, setting.UpdateMaxTokenAutoGroups(fmt.Sprint(previousMaxGroups)))
			})
			require.NoError(t, setting.UpdateUserUsableGroupsByJSONString(`{"default":"Default","vip":"VIP","empty":"Empty"}`))
			require.NoError(t, setting.UpdateMaxTokenAutoGroups("2"))
			require.NoError(t, ratio_setting.UpdateGroupRatioByJSONString(`{"default":1,"vip":1,"empty":1}`))
			const modelName = "affinity-retry-test"
			for _, spec := range []struct {
				id       int
				priority int64
				group    string
			}{{24, 4, "default"}, {27, 3, "default"}, {30, 2, "default"}, {34, 4, "vip"}, {37, 3, "vip"}} {
				channel := model.Channel{
					Id: spec.id, Name: fmt.Sprintf("channel-%d", spec.id), Type: constant.ChannelTypeOpenAI,
					Key: "test-only", Status: common.ChannelStatusEnabled, Models: modelName, Group: spec.group,
					Priority: common.GetPointer(spec.priority), Weight: common.GetPointer(uint(1)),
				}
				require.NoError(t, db.Create(&channel).Error)
				require.NoError(t, channel.AddAbilities(db))
			}
			for _, cached := range []bool{false, true} {
				common.MemoryCacheEnabled = cached
				model.InitChannelCache()
				for _, tc := range []struct {
					name, mode string
					binding    int
					retries    int
					autoGroups []string
					crossGroup bool
					want       []int
				}{
					{name: "ordinary routing", mode: "off", retries: 2, want: []int{24, 27, 30}},
					{name: "affinity miss", mode: "prefer", retries: 2, want: []int{24, 27, 30}},
					{name: "affinity hit", mode: "prefer", binding: 27, retries: 2, want: []int{27, 24, 30}},
					{name: "no retry budget", mode: "prefer", binding: 27, want: []int{27}},
					{name: "one retry", mode: "prefer", binding: 27, retries: 1, want: []int{27, 24}},
					{name: "strict session", mode: "strict", binding: 27, retries: 2, want: []int{27}},
					{name: "auto group", mode: "prefer", binding: 27, retries: 1, autoGroups: []string{"default", "vip"}, want: []int{27, 24}},
					{name: "cross group", mode: "prefer", binding: 27, retries: 1, autoGroups: []string{"default", "vip"}, crossGroup: true, want: []int{27, 24, 34, 37}},
					{name: "skip empty group", mode: "prefer", binding: 27, retries: 1, autoGroups: []string{"empty", "default"}, want: []int{27, 24, 30}},
				} {
					t.Run(fmt.Sprintf("cache=%t/%s", cached, tc.name), func(t *testing.T) {
						common.RetryTimes = tc.retries
						*affinity = operation_setting.ChannelAffinitySetting{
							Enabled: true, DefaultTTLSeconds: 60, MaxEntries: 100,
							Rules: []operation_setting.ChannelAffinityRule{{
								Name: t.Name(), ModelRegex: []string{"^" + modelName + "$"}, SessionMode: tc.mode,
								KeySources: []operation_setting.ChannelAffinityKeySource{{Type: "request_header", Key: "X-Session"}},
							}},
						}
						ctx := newPinRetryContext()
						ctx.Request.Header.Set("X-Session", t.Name())
						group := "default"
						common.SetContextKey(ctx, constant.ContextKeyUserGroup, "default")
						if tc.autoGroups != nil {
							group = "auto"
							common.SetContextKey(ctx, constant.ContextKeyTokenAutoGroups, tc.autoGroups)
							common.SetContextKey(ctx, constant.ContextKeyTokenCrossGroupRetry, tc.crossGroup)
						}
						if tc.binding != 0 {
							_, found := service.GetPreferredChannelByAffinity(ctx, modelName, group)
							require.False(t, found)
							service.RecordChannelAffinity(ctx, tc.binding)
							t.Cleanup(func() { service.ClearCurrentChannelAffinityCache(ctx) })
						}
						// HTTP distribution and the relay loop use separate RetryParam values.
						channel, _, selectionErr := service.SelectChannelForRequest(ctx, modelName, &service.RetryParam{Ctx: ctx, TokenGroup: group, ModelName: modelName})
						require.Nil(t, selectionErr)
						require.NotNil(t, channel)
						retry := &service.RetryParam{Ctx: ctx, TokenGroup: group, ModelName: modelName}
						upstreamErr := types.NewOpenAIError(errors.New("upstream failure"), types.ErrorCodeBadResponseStatusCode, http.StatusInternalServerError)
						var attempts []int
						for ; retry.GetRetry() <= common.RetryTimes; retry.IncreaseRetry() {
							if len(attempts) > 0 {
								var err error
								channel, _, err = service.CacheGetRandomSatisfiedChannel(retry)
								require.NoError(t, err)
								if channel == nil {
									break
								}
							}
							service.AppendUsedChannel(ctx, channel.Id)
							attempts = append(attempts, channel.Id)
							require.LessOrEqual(t, len(attempts), len(tc.want), "retry budget must not increase")
							if service.DecideRelayRetry(ctx, upstreamErr, common.RetryTimes-retry.GetRetry()).Action != "retry" {
								break
							}
						}
						assert.Equal(t, tc.want, attempts)
					})
				}
			}
		})
	}
}

func TestRequestPolicyRoutingDatabaseMatrix(t *testing.T) {
	require.NoError(t, i18n.Init())
	for _, dialect := range []struct{ kind, env string }{{"sqlite", ""}, {"mysql", "TEST_MYSQL_DSN"}, {"postgres", "TEST_POSTGRES_DSN"}} {
		t.Run(dialect.kind, func(t *testing.T) {
			dsn := ""
			if dialect.env != "" {
				dsn = os.Getenv(dialect.env)
				if dsn == "" {
					t.Skipf("%s not configured", dialect.env)
				}
			}
			db := modelManagementDB(t, dialect.kind, dsn)
			previousGroups := setting.UserUsableGroups2JSONString()
			previousRatios, err := common.Marshal(ratio_setting.GetGroupRatioCopy())
			require.NoError(t, err)
			require.NoError(t, setting.UpdateUserUsableGroupsByJSONString(`{"default":"Default"}`))
			require.NoError(t, ratio_setting.UpdateGroupRatioByJSONString(`{"default":1}`))
			t.Cleanup(func() {
				require.NoError(t, setting.UpdateUserUsableGroupsByJSONString(previousGroups))
				require.NoError(t, ratio_setting.UpdateGroupRatioByJSONString(string(previousRatios)))
			})
			// Channel 1 holds the session binding but is no longer usable.
			channels := []model.Channel{
				{Id: 1, Name: "A", Type: 1, Key: "test-only", Status: common.ChannelStatusAutoDisabled, Models: "policy-test", Group: "default", Priority: common.GetPointer(int64(10))},
				{Id: 2, Name: "B", Type: 1, Key: "test-only", Status: common.ChannelStatusEnabled, Models: "policy-test", Group: "default", Priority: common.GetPointer(int64(5))},
			}
			for i := range channels {
				require.NoError(t, db.Create(&channels[i]).Error)
				require.NoError(t, channels[i].AddAbilities(db))
			}
			affinity := operation_setting.GetChannelAffinitySetting()
			previousAffinity := *affinity
			t.Cleanup(func() { *affinity = previousAffinity })
			for _, cached := range []bool{false, true} {
				for _, keep := range []bool{false, true} {
					for _, tc := range []struct {
						globalMode, ruleMode string
						blocked              bool
					}{
						{"strict", "inherit", true},
						{"prefer", "strict", true},
						{"prefer", "inherit", false},
						{"strict", "prefer", false},
					} {
						t.Run(fmt.Sprintf("cache=%t/keep=%t/global=%s/rule=%s", cached, keep, tc.globalMode, tc.ruleMode), func(t *testing.T) {
							common.MemoryCacheEnabled = cached
							model.InitChannelCache()
							snapshot, err := model.BuildRequestPolicy(map[string]string{
								"channel_affinity_setting.enabled":                  "true",
								"channel_affinity_setting.session_mode":             tc.globalMode,
								"channel_affinity_setting.keep_on_channel_disabled": fmt.Sprint(keep),
								"channel_affinity_setting.rules":                    fmt.Sprintf(`[{"name":"session","model_regex":[".*"],"key_sources":[{"type":"request_header","key":"X-Session"}],"session_mode":%q}]`, tc.ruleMode),
							})
							require.NoError(t, err)
							*affinity = snapshot.Affinity
							seed := newPinRetryContext()
							seed.Request.Header.Set("X-Session", t.Name())
							_, found := service.GetPreferredChannelByAffinity(seed, "policy-test", "default")
							require.False(t, found)
							seed.Set("channel_id", 1)
							service.RecordChannelAffinity(seed, 1)
							t.Cleanup(func() { service.ClearCurrentChannelAffinityCache(seed) })
							bound, found := service.GetPreferredChannelByAffinity(seed, "policy-test", "default")
							require.True(t, found)
							require.Equal(t, 1, bound)

							request := newPinRetryContext()
							request.Request = httptest.NewRequest(http.MethodPost, "/v1/chat/completions", strings.NewReader(`{"model":"policy-test"}`))
							request.Request.Header.Set("Content-Type", "application/json")
							request.Request.Header.Set("X-Session", t.Name())
							common.SetContextKey(request, constant.ContextKeyUsingGroup, "default")
							middleware.Distribute()(request)
							events := service.RequestPolicy(request).Events()
							assert.True(t, slices.ContainsFunc(events, func(event service.PolicyEvent) bool { return event.Decision.Reason == "session_rule_matched" }), "decision events are recorded for every request")
							bound, found = service.GetPreferredChannelByAffinity(seed, "policy-test", "default")
							if tc.blocked {
								assert.Equal(t, http.StatusServiceUnavailable, request.Writer.Status())
								assert.True(t, request.IsAborted())
								assert.Equal(t, keep, found, "binding retention is independent of strict request handling")
								if found {
									assert.Equal(t, 1, bound)
								}
								return
							}
							assert.False(t, request.IsAborted())
							assert.Equal(t, 2, common.GetContextKeyInt(request, constant.ContextKeyChannelId), "prefer falls back to the next eligible channel")
							require.True(t, found)
							assert.Equal(t, 2, bound, "a successful fallback rebinds the session")
						})
					}
				}
			}
		})
	}
}

func TestRequestPolicyRetryAvoidsUsedChannelsDatabaseMatrix(t *testing.T) {
	require.NoError(t, i18n.Init())
	for _, dialect := range []struct{ kind, env string }{{"sqlite", ""}, {"mysql", "TEST_MYSQL_DSN"}, {"postgres", "TEST_POSTGRES_DSN"}} {
		t.Run(dialect.kind, func(t *testing.T) {
			dsn := os.Getenv(dialect.env)
			if dialect.env != "" && dsn == "" {
				t.Skipf("%s not configured", dialect.env)
			}
			db := modelManagementDB(t, dialect.kind, dsn)
			affinity := operation_setting.GetChannelAffinitySetting()
			previousAffinity := *affinity
			t.Cleanup(func() { *affinity = previousAffinity })
			for _, cached := range []bool{false, true} {
				for _, tc := range []struct {
					name          string
					boundPriority int64
					backupStatus  int
					backupGroup   string
					pin           bool
					mode          string
					want          int
				}{
					{"lower priority session", 9, common.ChannelStatusEnabled, "default", false, "prefer", 2},
					{"higher priority session", 11, common.ChannelStatusEnabled, "default", false, "prefer", 2},
					{"same priority peer", 10, common.ChannelStatusEnabled, "default", false, "prefer", 2},
					{"disabled backup", 9, common.ChannelStatusManuallyDisabled, "default", false, "prefer", 9},
					{"different group cannot bypass isolation", 9, common.ChannelStatusEnabled, "private", false, "prefer", 9},
					{"explicit token pin stays pinned", 9, common.ChannelStatusEnabled, "default", true, "prefer", 9},
					{"strict session does not retry", 9, common.ChannelStatusEnabled, "default", false, "strict", 0},
				} {
					t.Run(fmt.Sprintf("cache=%t/%s", cached, tc.name), func(t *testing.T) {
						require.NoError(t, db.Where("id > 0").Delete(&model.Channel{}).Error)
						require.NoError(t, db.Where("channel_id > 0").Delete(&model.Ability{}).Error)
						channels := []model.Channel{
							{Id: 2, Name: "backup", Type: 1, Key: "fixture-only", Status: tc.backupStatus, Models: "retry-fixture", Group: tc.backupGroup, Priority: common.GetPointer(int64(10))},
							{Id: 9, Name: "preferred", Type: 1, Key: "fixture-only", Status: common.ChannelStatusEnabled, Models: "retry-fixture", Group: "default", Priority: &tc.boundPriority},
						}
						for i := range channels {
							require.NoError(t, db.Create(&channels[i]).Error)
							require.NoError(t, channels[i].AddAbilities(db))
						}
						common.MemoryCacheEnabled = cached
						model.InitChannelCache()
						snapshot, err := model.BuildRequestPolicy(map[string]string{
							"channel_affinity_setting.enabled": "true",
							"channel_affinity_setting.rules":   fmt.Sprintf(`[{"name":"session","model_regex":[".*"],"key_sources":[{"type":"request_header","key":"X-Session"}],"session_mode":%q}]`, tc.mode),
						})
						require.NoError(t, err)
						*affinity = snapshot.Affinity
						seed := newPinRetryContext()
						seed.Request.Header.Set("X-Session", t.Name())
						service.GetPreferredChannelByAffinity(seed, "retry-fixture", "default")
						seed.Set("channel_id", 9)
						service.RecordChannelAffinity(seed, 9)
						t.Cleanup(func() { service.ClearCurrentChannelAffinityCache(seed) })
						request := newPinRetryContext()
						request.Request.Header.Set("X-Session", t.Name())
						retry := &service.RetryParam{Ctx: request, TokenGroup: "default", ModelName: "retry-fixture", Retry: common.GetPointer(0)}
						first, _, selectErr := service.SelectChannelForRequest(request, "retry-fixture", retry)
						require.Nil(t, selectErr)
						require.Equal(t, 9, first.Id)
						service.AppendUsedChannel(request, first.Id)
						failure := types.NewOpenAIError(errors.New("auth_unavailable: account pool exhausted"), types.ErrorCodeBadResponseStatusCode, http.StatusServiceUnavailable)
						decision := service.DecideRelayRetry(request, failure, 1)
						if tc.mode == "strict" {
							assert.Equal(t, "strict_session", decision.Reason)
							assert.Equal(t, "stop", decision.Action)
							return
						}
						require.Equal(t, "retry", decision.Action)
						if tc.pin {
							service.GetChannelConstraints(request).AddPin(dto.ChannelPin{ChannelId: 9, Source: dto.PinSourceToken, Rank: dto.PinRankToken, RetryMode: dto.PinRetrySameChannel})
						}
						retry.SetRetry(1)
						second, _, selectErr := service.SelectChannelForRequest(request, "retry-fixture", retry)
						require.Nil(t, selectErr)
						require.NotNil(t, second)
						assert.Equal(t, tc.want, second.Id)
					})
				}
			}
		})
	}
}
