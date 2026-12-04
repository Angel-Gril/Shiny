package system_setting

import (
	"errors"
	"net/mail"
	"net/url"
	"strings"

	"github.com/QuantumNous/new-api/setting/config"
)

// RUPublicLinks contains public contact information only, never bot or OAuth credentials.
type RUPublicLinks struct {
	TelegramChannelURL string `json:"telegram_channel_url"`
	TelegramGroupURL   string `json:"telegram_group_url"`
	SupportURL         string `json:"support_url"`
	SupportEmail       string `json:"support_email"`
}

var ruPublicLinks = RUPublicLinks{
	TelegramChannelURL: "https://t.me/shinyapi",
	SupportEmail:       "Ru_ShinyAPI@gmail.com",
}

func init() {
	config.GlobalConfig.Register("ru_public_links", &ruPublicLinks)
}

func GetRUPublicLinks() *RUPublicLinks { return &ruPublicLinks }

// ValidateRUPublicLink also rejects unknown fields so typos cannot become unused options.
func ValidateRUPublicLink(key, value string) error {
	if value != strings.TrimSpace(value) || len(value) > 2048 {
		return errors.New("Enter a valid public contact link or email address")
	}
	switch key {
	case "support_email":
		if value == "" {
			return nil
		}
		address, err := mail.ParseAddress(value)
		if err != nil || address.Address != value || strings.ContainsAny(value, "\r\n:?&#") {
			return errors.New("Enter a valid email address")
		}
		return nil
	case "telegram_channel_url", "telegram_group_url", "support_url":
		if value == "" {
			return nil
		}
		parsed, err := url.Parse(value)
		if err != nil || parsed.Scheme != "https" || parsed.Hostname() == "" || parsed.User != nil || strings.ContainsAny(value, "\r\n\\") {
			return errors.New("Enter an absolute HTTPS URL without credentials")
		}
		if strings.HasPrefix(key, "telegram_") && (parsed.Host != "t.me" || parsed.Path == "" || parsed.Path == "/") {
			return errors.New("Enter a Telegram link starting with https://t.me/")
		}
		return nil
	default:
		return errors.New("Unknown public contact setting")
	}
}
