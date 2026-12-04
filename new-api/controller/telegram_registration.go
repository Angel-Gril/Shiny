package controller

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/oauth"
	"github.com/QuantumNous/new-api/setting"
	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

const telegramRegistrationPurpose = "telegram_registration"

type telegramRegistrationState struct {
	TelegramID     string `json:"telegram_id"`
	Name           string `json:"name"`
	BrowserBinding string `json:"browser_binding"`
	Configuration  string `json:"configuration"`
	AffiliateCode  string `json:"affiliate_code,omitempty"`
}

func telegramRegistrationEnabled() bool {
	return setting.IsRUSiteProfile() && common.RegisterEnabled && system_setting.GetTelegramSettings().RegistrationEnabled && oauth.TelegramConfigurationError() == nil
}

func telegramCookieName(suffix string) string {
	name := "new_api_tg_" + suffix
	if common.SessionCookieSecure {
		return "__Host-" + name
	}
	return name
}

func writeTelegramCookie(c *gin.Context, suffix, value string, age int) {
	expires := time.Now().Add(time.Duration(age) * time.Second)
	if age < 0 {
		expires = time.Unix(1, 0)
	}
	http.SetCookie(c.Writer, &http.Cookie{Name: telegramCookieName(suffix), Value: value, Path: "/", MaxAge: age, Expires: expires, HttpOnly: true, Secure: common.SessionCookieSecure, SameSite: http.SameSiteLaxMode})
}

func telegramBrowserBinding(c *gin.Context) (string, error) {
	cookie, _ := c.Cookie(telegramCookieName("browser"))
	decoded, err := base64.RawURLEncoding.DecodeString(cookie)
	if err != nil || len(decoded) != 32 {
		random := make([]byte, 32)
		if _, err := rand.Read(random); err != nil {
			return "", err
		}
		cookie = base64.RawURLEncoding.EncodeToString(random)
	}
	writeTelegramCookie(c, "browser", cookie, int(oauthAuthFlowTTL/time.Second))
	return common.GenerateHMACWithKey([]byte(common.SessionSecret), "tg-browser:"+cookie), nil
}

func validTelegramBrowser(c *gin.Context, binding string) bool {
	cookie, err := c.Cookie(telegramCookieName("browser"))
	decoded, decodeErr := base64.RawURLEncoding.DecodeString(cookie)
	if err != nil || decodeErr != nil || len(decoded) != 32 || binding == "" {
		return false
	}
	actual := common.GenerateHMACWithKey([]byte(common.SessionSecret), "tg-browser:"+cookie)
	return subtle.ConstantTimeCompare([]byte(actual), []byte(binding)) == 1
}

func telegramConfigurationVersion() string {
	s := system_setting.GetTelegramSettings()
	return common.GenerateHMACWithKey([]byte(common.SessionSecret), "tg-registration:"+s.ClientID+":"+s.ClientSecret+":"+system_setting.ServerAddress)
}

func telegramLegalVersion() string {
	s := system_setting.GetLegalSettings()
	return fmt.Sprintf("%x", sha256.Sum256([]byte(s.UserAgreement+"\x00"+s.PrivacyPolicy)))
}

func telegramRegistrationDescription(state telegramRegistrationState, flow *model.AuthFlow) gin.H {
	return gin.H{"registration_id": common.GenerateHMACWithKey([]byte(common.SessionSecret), "tg-ceremony:"+flow.TokenHash), "action": "telegram_registration", "display_name": state.Name, "expires_at": flow.ExpiresAt.Unix(), "legal_version": telegramLegalVersion()}
}

func beginTelegramRegistration(c *gin.Context, user *oauth.OAuthUser, previous oauthFlowPayload) {
	setAuthNoStore(c)
	if !telegramRegistrationEnabled() || !validTelegramBrowser(c, previous.BrowserBinding) {
		writeSecurityOperationError(c, model.ErrAuthFlowInvalid)
		return
	}
	name := []rune(strings.TrimSpace(user.DisplayName))
	if len(name) > 20 {
		name = name[:20]
	}
	if len(name) == 0 {
		name = []rune("Telegram User")
	}
	state := telegramRegistrationState{TelegramID: user.ProviderUserID, Name: string(name), BrowserBinding: previous.BrowserBinding, Configuration: telegramConfigurationVersion(), AffiliateCode: previous.AffiliateCode}
	payload, err := common.Marshal(state)
	if err != nil {
		writeSecurityOperationError(c, err)
		return
	}
	token, flow, err := model.CreateAuthFlow(model.AuthFlowCreate{Purpose: telegramRegistrationPurpose, Provider: "telegram", Intent: "register", Payload: string(payload), ExpiresAt: time.Now().Add(oauthAuthFlowTTL)})
	if err != nil {
		writeSecurityOperationError(c, err)
		return
	}
	_, _ = telegramBrowserBinding(c)
	writeTelegramCookie(c, "registration", token, int(oauthAuthFlowTTL/time.Second))
	common.ApiSuccess(c, telegramRegistrationDescription(state, flow))
}

func pendingTelegramRegistration(c *gin.Context) (string, *model.AuthFlow, telegramRegistrationState, error) {
	var state telegramRegistrationState
	if !telegramRegistrationEnabled() {
		return "", nil, state, oauth.ErrTelegramAccountNotBound
	}
	token, err := c.Cookie(telegramCookieName("registration"))
	if err != nil {
		return "", nil, state, model.ErrAuthFlowInvalid
	}
	flow, err := model.GetAuthFlow(token, model.AuthFlowMatch{Purpose: telegramRegistrationPurpose, Provider: "telegram", Intent: "register"})
	if err != nil {
		return "", nil, state, err
	}
	if common.UnmarshalJsonStr(flow.Payload, &state) != nil || !validTelegramBrowser(c, state.BrowserBinding) || state.Configuration != telegramConfigurationVersion() {
		return "", nil, state, model.ErrAuthFlowInvalid
	}
	return token, flow, state, nil
}

func GetTelegramRegistration(c *gin.Context) {
	setAuthNoStore(c)
	_, flow, state, err := pendingTelegramRegistration(c)
	if err != nil {
		writeSecurityOperationError(c, err)
		return
	}
	common.ApiSuccess(c, telegramRegistrationDescription(state, flow))
}

func CompleteTelegramRegistration(c *gin.Context) {
	setAuthNoStore(c)
	var request struct {
		Agreed         bool   `json:"agreed"`
		LegalVersion   string `json:"legal_version"`
		RegistrationID string `json:"registration_id"`
	}
	if common.DecodeJson(c.Request.Body, &request) != nil {
		common.ApiErrorT(c, "Invalid parameters")
		return
	}
	token, pending, state, err := pendingTelegramRegistration(c)
	if err != nil {
		writeSecurityOperationError(c, err)
		return
	}
	expectedID := common.GenerateHMACWithKey([]byte(common.SessionSecret), "tg-ceremony:"+pending.TokenHash)
	if subtle.ConstantTimeCompare([]byte(request.RegistrationID), []byte(expectedID)) != 1 {
		writeSecurityOperationError(c, model.ErrAuthFlowInvalid)
		return
	}
	if !request.Agreed || request.LegalVersion != telegramLegalVersion() {
		common.ApiErrorT(c, "Review and accept the current agreements before creating your Telegram account")
		return
	}
	inviterID := 0
	if state.AffiliateCode != "" {
		inviterID, _ = model.GetUserIdByAffCode(state.AffiliateCode)
	}
	user := &model.User{Username: "tg_" + common.GetRandomString(16), DisplayName: state.Name, Role: common.RoleCommonUser, Status: common.UserStatusEnabled, InviterId: inviterID}
	_, err = model.ConsumeAuthFlowWithAction(token, model.AuthFlowMatch{Purpose: telegramRegistrationPurpose, Provider: "telegram", Intent: "register"}, func(tx *gorm.DB, flow *model.AuthFlow) error {
		if !telegramRegistrationEnabled() || state.Configuration != telegramConfigurationVersion() || request.LegalVersion != telegramLegalVersion() {
			return model.ErrAuthFlowInvalid
		}
		return model.CreateTelegramUserWithTx(tx, user, state.TelegramID, inviterID)
	})
	if err != nil {
		writeSecurityOperationError(c, err)
		return
	}
	writeTelegramCookie(c, "registration", "", -1)
	user.FinalizeOAuthUserCreation(inviterID)
	model.RecordLog(user.Id, model.LogTypeSystem, common.NewMessage("Telegram registration completed after accepting agreements version {{version}}", map[string]any{"version": request.LegalVersion}))
	c.Set("login_method", "oauth:telegram")
	setupLogin(user, nil, c)
}
