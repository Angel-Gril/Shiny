package controller

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestRUPublicLinksValidateAndExposeOnlyPublicContacts(t *testing.T) {
	settings := system_setting.GetRUPublicLinks()
	original := *settings
	t.Cleanup(func() { *settings = original })
	*settings = system_setting.RUPublicLinks{TelegramChannelURL: "https://t.me/example", SupportEmail: "support@example.com"}
	for _, profile := range []string{"ru", ""} {
		t.Run(profile, func(t *testing.T) {
			t.Setenv("SHINY_SITE_PROFILE", profile)
			r := httptest.NewRecorder()
			c, _ := gin.CreateTestContext(r)
			c.Request = httptest.NewRequest(http.MethodGet, "/api/status", nil)
			GetStatus(c)
			var response struct {
				Data map[string]any `json:"data"`
			}
			require.NoError(t, common.Unmarshal(r.Body.Bytes(), &response))
			if profile != "ru" {
				assert.NotContains(t, response.Data, "public_links")
				return
			}
			links, ok := response.Data["public_links"].(map[string]any)
			require.True(t, ok)
			assert.Equal(t, map[string]any{"telegram_channel_url": "https://t.me/example", "telegram_group_url": "", "support_url": "", "support_email": "support@example.com"}, links)
		})
	}
	for _, tc := range []struct {
		key, value string
		valid      bool
	}{
		{"telegram_channel_url", "https://t.me/channel", true},
		{"telegram_group_url", "https://t.me/+invite", true},
		{"telegram_channel_url", "", true},
		{"support_url", "https://support.example.com/help", true},
		{"support_email", "", true},
		{"support_email", "support@example.com", true},
		{"telegram_group_url", "https://t.me.evil.test/group", false},
		{"telegram_group_url", "https://t.me/", false},
		{"support_url", "javascript:alert(1)", false},
		{"support_url", "http://support.example.com", false},
		{"support_url", "https://user:password@example.com", false},
		{"support_email", "Support <support@example.com>", false},
		{"support_email", "support@example.com\r\nBcc:test@example.com", false},
		{"bot_token", "", false},
	} {
		t.Run(tc.key+tc.value, func(t *testing.T) {
			err := system_setting.ValidateRUPublicLink(tc.key, tc.value)
			if tc.valid {
				require.NoError(t, err)
			} else {
				require.Error(t, err)
			}
		})
	}
}

func TestRUPublicLinksRejectInvalidOptionBeforePersistence(t *testing.T) {
	t.Setenv("SHINY_SITE_PROFILE", "ru")
	r := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(r)
	c.Request = httptest.NewRequest(http.MethodPut, "/api/option/", strings.NewReader(`{"key":"ru_public_links.support_url","value":"javascript:alert(1)"}`))
	UpdateOption(c)
	var response struct {
		Success bool `json:"success"`
	}
	require.NoError(t, common.Unmarshal(r.Body.Bytes(), &response))
	assert.False(t, response.Success)
}

func TestRUStatusUsesLocalBrandWhenLogoIsEmptyAndPreservesCustomLogo(t *testing.T) {
	previous := common.Logo
	t.Cleanup(func() { common.Logo = previous })
	for _, tc := range []struct{ profile, logo, expected string }{
		{"ru", "", "/static/ru-brand/mark-v1.svg"},
		{"ru", "https://ru.example.com/custom.svg", "https://ru.example.com/custom.svg"},
		{"", "", ""},
	} {
		t.Run(tc.profile+tc.logo, func(t *testing.T) {
			t.Setenv("SHINY_SITE_PROFILE", tc.profile)
			common.Logo = tc.logo
			response := httptest.NewRecorder()
			c, _ := gin.CreateTestContext(response)
			c.Request = httptest.NewRequest(http.MethodGet, "/api/status", nil)
			GetStatus(c)
			var payload struct {
				Data struct {
					Logo string `json:"logo"`
				} `json:"data"`
			}
			require.NoError(t, common.Unmarshal(response.Body.Bytes(), &payload))
			assert.Equal(t, tc.expected, payload.Data.Logo)
			assert.Equal(t, tc.logo, common.Logo, "the status fallback must not rewrite operator settings")
		})
	}
}
