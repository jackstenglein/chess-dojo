package analytics

import (
	"testing"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
	stripe "github.com/stripe/stripe-go/v81"
)

func TestCheckoutGaFieldsDropsInvalidIds(t *testing.T) {
	fields := CheckoutGaFields("chess_dojo_backend", "not-a-session", false)
	if len(fields) != 0 {
		t.Fatalf("invalid ids were kept: %#v", fields)
	}

	fields = CheckoutGaFields("123.456", "1700000000", true)
	if fields["ga_client_id"] != "123.456" || fields["ga_session_id"] != "1700000000" || fields["ga_debug"] != "1" {
		t.Fatalf("valid ids were dropped: %#v", fields)
	}
}

func TestGaPurchaseRequestUsesBrowserSession(t *testing.T) {
	user := &database.User{
		Username:           "user-1",
		DojoCohort:         "1000-1100",
		SubscriptionStatus: database.SubscriptionStatus_Subscribed,
		SubscriptionTier:   database.SubscriptionTier_Lecture,
	}
	session := &stripe.CheckoutSession{
		ID:          "cs_test",
		Currency:    "usd",
		AmountTotal: 6700,
		Metadata: map[string]string{
			"ga_client_id":  "123.456",
			"ga_session_id": "1700000000",
			"tier":          "LECTURE",
			"interval":      "year",
			"priceId":       "price_123",
			"ga_debug":      "1",
			"ipAddress":     "1.2.3.4",
			"userAgent":     "TestAgent",
		},
	}

	request, err := gaPurchaseRequest(user, session)
	if err != nil {
		t.Fatal(err)
	}
	if request.ClientId != "123.456" {
		t.Fatalf("client id = %q", request.ClientId)
	}
	if request.UserId != "user-1" {
		t.Fatalf("user id = %q", request.UserId)
	}

	params, ok := request.Events[0].Params.(gaPurchaseEventParams)
	if !ok {
		t.Fatalf("params type = %T", request.Events[0].Params)
	}
	if params.SessionId != 1700000000 || params.EngagementTimeMsec != 1 || params.DebugMode != 1 {
		t.Fatalf("session params = %+v", params)
	}
	if params.Currency != "USD" || params.Value != 67 || params.TransactionId != "cs_test" {
		t.Fatalf("purchase params = %+v", params)
	}
	item := params.Items[0]
	if item.Id != "price_123" || item.Name != "Workshops" || item.Variant != "year" || item.Price != 67 || item.Quantity != 1 {
		t.Fatalf("item = %+v", item)
	}
}

func TestGaPurchaseRequestSkipsMissingClientId(t *testing.T) {
	_, err := gaPurchaseRequest(&database.User{Username: "user-1"}, &stripe.CheckoutSession{
		ID: "cs_test",
		Metadata: map[string]string{
			"ga_session_id": "1700000000",
		},
	})
	if err == nil {
		t.Fatal("expected an error when the client id is missing")
	}
}

func TestGaPurchaseRequestStillSendsWithoutSessionId(t *testing.T) {
	request, err := gaPurchaseRequest(&database.User{Username: "user-1"}, &stripe.CheckoutSession{
		ID:          "cs_test",
		Currency:    "usd",
		AmountTotal: 2000,
		Metadata: map[string]string{
			"ga_client_id": "123.456",
			"tier":         "BASIC",
			"interval":     "month",
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	params := request.Events[0].Params.(gaPurchaseEventParams)
	if params.SessionId != 0 || params.DebugMode != 0 {
		t.Fatalf("session params = %+v", params)
	}
	if params.Items[0].Name != "Core" || params.Items[0].Variant != "month" {
		t.Fatalf("item = %+v", params.Items[0])
	}
}

func TestGaPurchaseRequestIgnoresOversizedSessionId(t *testing.T) {
	request, err := gaPurchaseRequest(&database.User{Username: "user-1"}, &stripe.CheckoutSession{
		ID: "cs_test",
		Metadata: map[string]string{
			"ga_client_id":  "123.456",
			"ga_session_id": "99999999999999999999",
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	params := request.Events[0].Params.(gaPurchaseEventParams)
	if params.SessionId != 0 {
		t.Fatalf("session id = %d", params.SessionId)
	}
}

func TestSubscriptionItemName(t *testing.T) {
	if subscriptionItemName("GAME_REVIEW") != "Game & Profile Review" {
		t.Fatal(subscriptionItemName("GAME_REVIEW"))
	}
	if subscriptionItemName("") != "Core" {
		t.Fatal("empty tier should be Core")
	}
}
