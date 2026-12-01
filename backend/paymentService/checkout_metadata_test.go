package payment

import (
	"testing"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

func TestSubscriptionCheckoutMetadataStoresGaSession(t *testing.T) {
	user := &database.User{Username: "user-1"}
	request := &PurchaseSubscriptionRequest{
		Tier:        database.SubscriptionTier_GameReview,
		Interval:    "month",
		GaClientId:  "123.456",
		GaSessionId: "1700000000",
		GaDebug:     true,
	}

	metadata := subscriptionCheckoutMetadata(user, request, "price_abc", "agent", "1.1.1.1")
	if metadata["ga_client_id"] != "123.456" || metadata["ga_session_id"] != "1700000000" || metadata["ga_debug"] != "1" {
		t.Fatalf("ga fields = %#v", metadata)
	}
	if metadata["tier"] != "GAME_REVIEW" || metadata["interval"] != "month" || metadata["priceId"] != "price_abc" {
		t.Fatalf("plan fields = %#v", metadata)
	}
	if metadata["username"] != "user-1" || metadata["type"] != string(CheckoutSessionType_Subscription) {
		t.Fatalf("identity fields = %#v", metadata)
	}
}

func TestSubscriptionCheckoutMetadataDropsInvalidGaIds(t *testing.T) {
	metadata := subscriptionCheckoutMetadata(
		&database.User{Username: "user-1"},
		&PurchaseSubscriptionRequest{
			Tier:        database.SubscriptionTier_Basic,
			Interval:    "year",
			GaClientId:  "chess_dojo_backend",
			GaSessionId: "session",
		},
		"price_abc",
		"agent",
		"1.1.1.1",
	)
	if _, ok := metadata["ga_client_id"]; ok {
		t.Fatal("invalid client id was stored")
	}
	if _, ok := metadata["ga_session_id"]; ok {
		t.Fatal("invalid session id was stored")
	}
	if _, ok := metadata["ga_debug"]; ok {
		t.Fatal("debug flag was stored")
	}
}
