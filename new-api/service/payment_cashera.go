package service

import (
	"context"
	"errors"
	"net/http"
	"net/url"
	"slices"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting"
	"github.com/google/uuid"
	"github.com/shopspring/decimal"
)

type casheraTransaction struct {
	UUID          string `json:"uuid"`
	Type          string `json:"type"`
	ExternalID    string `json:"external_id"`
	Status        string `json:"status"`
	Amount        *int64 `json:"amount"`
	Currency      string `json:"currency"`
	PaymentMethod string `json:"payment_method"`
	PaymentURL    string `json:"payment_url"`
}

func (client *HostedPaymentClient) casheraAPI(ctx context.Context, method, path string, body any) (*casheraTransaction, error) {
	if client.Config.Environment != "live" {
		return nil, errors.New("Cashera has no documented sandbox API")
	}
	var raw []byte
	if body != nil {
		var err error
		raw, err = common.Marshal(body)
		if err != nil {
			return nil, err
		}
	}
	headers := http.Header{}
	headers.Set("X-Api-Key", client.Config.APIKey)
	headers.Set("Content-Type", "application/json")
	response, _, status, err := client.request(ctx, method, "https://api.cashera.cash/api/v1/integration/transactions"+path, raw, headers)
	if err != nil {
		return nil, err
	}
	var transaction casheraTransaction
	if err := hostedDecodeResponse(response, status, &transaction); err != nil {
		return nil, err
	}
	return &transaction, nil
}

func (transaction *casheraTransaction) matches(order *model.HostedPayment, remoteID string) error {
	amount, err := HostedMinorAmount(order.Amount)
	if err != nil || transaction.Amount == nil || *transaction.Amount != amount || transaction.Currency != "RUB" ||
		transaction.Type != "deposit" || transaction.Currency != order.Currency || transaction.ExternalID != order.TradeNo || uuid.Validate(transaction.UUID) != nil ||
		(remoteID != "" && transaction.UUID != remoteID) ||
		!slices.Contains([]string{"pending", "paid", "canceled", "failed", "expired", "refunded", "chargeback"}, transaction.Status) {
		return errors.New("Cashera transaction does not match the saved order")
	}
	return nil
}

func (client *HostedPaymentClient) createCashera(ctx context.Context, order *model.HostedPayment, options HostedCheckoutOptions) (*HostedCheckout, error) {
	amount, err := HostedMinorAmount(order.Amount)
	if err != nil || order.Currency != "RUB" || (client.Config.PaymentMethod == "card" && amount < 5000) {
		return nil, errors.New("invalid Cashera RUB amount; card requires at least 50 RUB")
	}
	if _, err := setting.HostedCheckoutURL(options.WebhookURL, nil); err != nil {
		return nil, errors.New("Cashera requires an HTTPS callback URL")
	}
	if _, err := setting.HostedCheckoutURL(options.ReturnURL, nil); err != nil {
		return nil, errors.New("Cashera requires an HTTPS return URL")
	}
	body := map[string]any{
		"amount": amount, "currency": "RUB", "external_id": order.TradeNo,
		"description": "API credit top-up", "callback_url": options.WebhookURL,
		"success_url": options.ReturnURL, "fail_url": options.ReturnURL,
	}
	if client.Config.PaymentMethod != "" {
		body["payment_method"] = client.Config.PaymentMethod
	}
	transaction, err := client.casheraAPI(ctx, http.MethodPost, "", body)
	if err != nil {
		return nil, err
	}
	if err := transaction.matches(order, ""); err != nil {
		return nil, err
	}
	checkoutURL, err := setting.HostedCheckoutURL(transaction.PaymentURL, client.Config.CheckoutHosts)
	if err != nil {
		return nil, err
	}
	return &HostedCheckout{RemoteID: transaction.UUID, URL: checkoutURL}, nil
}

func (client *HostedPaymentClient) verifyCashera(body []byte, headers http.Header) (*HostedPaymentEvent, error) {
	// Cashera authenticates callbacks with two static headers, not a body
	// signature. Never fulfill their contents without an authenticated GET.
	if client.Config.APIKey == "" || client.Config.WebhookSecret == "" ||
		!hostedEqualSignature([]byte(client.Config.APIKey), []byte(headers.Get("X-Api-Key"))) ||
		!hostedEqualSignature([]byte(client.Config.WebhookSecret), []byte(headers.Get("X-Secret"))) {
		return nil, errors.New("invalid Cashera callback credentials")
	}
	var event struct {
		Event       string              `json:"event"`
		Transaction *casheraTransaction `json:"transaction"`
	}
	if common.Unmarshal(body, &event) != nil || event.Event == "" {
		return nil, errors.New("invalid Cashera notification")
	}
	if event.Event != "transaction.status_updated" {
		return nil, nil
	}
	transaction := event.Transaction
	if transaction == nil || transaction.Type != "deposit" || uuid.Validate(transaction.UUID) != nil || transaction.ExternalID == "" ||
		transaction.Amount == nil || *transaction.Amount <= 0 || transaction.Currency != "RUB" {
		return nil, errors.New("invalid Cashera transaction notification")
	}
	if transaction.Status != "paid" {
		return nil, nil
	}
	return &HostedPaymentEvent{Reference: transaction.ExternalID, RemoteID: transaction.UUID, ExpectsPaid: true}, nil
}

func (client *HostedPaymentClient) queryCashera(ctx context.Context, order *model.HostedPayment, remoteID string) (*HostedPaymentResult, error) {
	path := "/by-external-id/" + url.PathEscape(order.TradeNo)
	if remoteID != "" {
		if uuid.Validate(remoteID) != nil {
			return nil, errors.New("invalid Cashera transaction ID")
		}
		path = "/" + url.PathEscape(remoteID)
	}
	transaction, err := client.casheraAPI(ctx, http.MethodGet, path, nil)
	if err != nil {
		return nil, err
	}
	if err := transaction.matches(order, remoteID); err != nil {
		return nil, err
	}
	return &HostedPaymentResult{Reference: transaction.ExternalID, RemoteID: transaction.UUID,
		Amount:   decimal.NewFromInt(*transaction.Amount).Div(decimal.NewFromInt(100)).StringFixed(2),
		Currency: transaction.Currency, Paid: transaction.Status == "paid"}, nil
}
