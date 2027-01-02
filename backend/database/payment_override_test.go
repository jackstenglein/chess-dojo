package database

import (
	"testing"
	"time"
)

func TestBuildUserUpdateEndPaymentOverride_restoresStripe(t *testing.T) {
	user := &User{
		SubscriptionStatus: SubscriptionStatus_Subscribed,
		SubscriptionTier:   SubscriptionTier_Lecture,
		PaymentInfo: &PaymentInfo{
			CustomerId:                  PaymentCustomerIdOverride,
			PreservedCustomerId:         "cus_test123",
			PreservedSubscriptionId:     "sub_test456",
			PreservedSubscriptionStatus: string(SubscriptionStatus_Subscribed),
			PreservedSubscriptionTier:   string(SubscriptionTier_Basic),
		},
	}

	update := BuildUserUpdateEndPaymentOverride(user, PaymentOverrideRevokedBySystem)
	if update.PaymentInfo == nil {
		t.Fatal("expected payment info")
	}
	if update.PaymentInfo.CustomerId != "cus_test123" {
		t.Fatalf("customerId = %q, want cus_test123", update.PaymentInfo.CustomerId)
	}
	if update.PaymentInfo.SubscriptionId != "sub_test456" {
		t.Fatalf("subscriptionId = %q, want sub_test456", update.PaymentInfo.SubscriptionId)
	}
	if *update.SubscriptionStatus != string(SubscriptionStatus_Subscribed) {
		t.Fatalf("status = %q", *update.SubscriptionStatus)
	}
	if *update.SubscriptionTier != string(SubscriptionTier_Basic) {
		t.Fatalf("tier = %q", *update.SubscriptionTier)
	}
}

func TestBuildUserUpdateEndPaymentOverride_noPreservedStripe(t *testing.T) {
	user := &User{
		PaymentInfo: &PaymentInfo{
			CustomerId: PaymentCustomerIdOverride,
		},
	}

	update := BuildUserUpdateEndPaymentOverride(user, "admin")
	if update.PaymentInfo.CustomerId != "" {
		t.Fatalf("customerId = %q, want empty", update.PaymentInfo.CustomerId)
	}
	if *update.SubscriptionStatus != string(SubscriptionStatus_NotSubscribed) {
		t.Fatalf("status = %q", *update.SubscriptionStatus)
	}
}

func TestApplyStripePreservationForOverride(t *testing.T) {
	user := &User{
		SubscriptionStatus: SubscriptionStatus_Subscribed,
		SubscriptionTier:   SubscriptionTier_GameReview,
		PaymentInfo: &PaymentInfo{
			CustomerId:     "cus_abc",
			SubscriptionId: "sub_xyz",
		},
	}
	pi := &PaymentInfo{}
	ApplyStripePreservationForOverride(pi, user)
	if pi.PreservedCustomerId != "cus_abc" {
		t.Fatalf("preserved customer = %q", pi.PreservedCustomerId)
	}
	if pi.PreservedSubscriptionTier != string(SubscriptionTier_GameReview) {
		t.Fatalf("preserved tier = %q", pi.PreservedSubscriptionTier)
	}
}

func TestIsPaymentOverrideExpired(t *testing.T) {
	past := time.Now().Add(-time.Hour).Format(time.RFC3339)
	pi := &PaymentInfo{
		CustomerId: PaymentCustomerIdOverride,
		ExpiresAt:  past,
	}
	if !isPaymentOverrideExpired(pi, time.Now()) {
		t.Fatal("expected expired")
	}
}

func TestPreserveStripeUpdateDuringOverride_keepsComplimentaryAccess(t *testing.T) {
	future := time.Now().Add(24 * time.Hour).Format(time.RFC3339)
	user := &User{
		SubscriptionStatus: SubscriptionStatus_Subscribed,
		SubscriptionTier:   SubscriptionTier_GameReview,
		PaymentInfo: &PaymentInfo{
			CustomerId:                  PaymentCustomerIdOverride,
			ExpiresAt:                   future,
			OverrideGrantedBy:           "admin",
			PreservedCustomerId:         "cus_test123",
			PreservedSubscriptionId:     "sub_test456",
			PreservedSubscriptionStatus: string(SubscriptionStatus_Subscribed),
			PreservedSubscriptionTier:   string(SubscriptionTier_Basic),
		},
	}
	canceled := string(SubscriptionStatus_Canceled)
	free := string(SubscriptionTier_Free)
	stripeUpdate := &UserUpdate{
		PaymentInfo:        &PaymentInfo{CustomerId: "cus_test123", SubscriptionId: "sub_test456"},
		SubscriptionStatus: &canceled,
		SubscriptionTier:   &free,
	}

	update := PreserveStripeUpdateDuringOverride(user, stripeUpdate, time.Now())
	if update.SubscriptionStatus != nil || update.SubscriptionTier != nil {
		t.Fatalf("status = %v, tier = %v, want both unchanged", update.SubscriptionStatus, update.SubscriptionTier)
	}
	if update.PaymentInfo.CustomerId != PaymentCustomerIdOverride {
		t.Fatalf("customerId = %q, want %q", update.PaymentInfo.CustomerId, PaymentCustomerIdOverride)
	}
	if update.PaymentInfo.ExpiresAt != future || update.PaymentInfo.OverrideGrantedBy != "admin" {
		t.Fatalf("override details were not kept: %+v", update.PaymentInfo)
	}

	// When the override ends, the user gets the canceled Stripe subscription back.
	user.PaymentInfo = update.PaymentInfo
	end := BuildUserUpdateEndPaymentOverride(user, PaymentOverrideRevokedBySystem)
	if end.PaymentInfo.CustomerId != "cus_test123" || end.PaymentInfo.SubscriptionId != "sub_test456" {
		t.Fatalf("billing after override = %q/%q, want cus_test123/sub_test456", end.PaymentInfo.CustomerId, end.PaymentInfo.SubscriptionId)
	}
	if *end.SubscriptionStatus != canceled || *end.SubscriptionTier != free {
		t.Fatalf("after override: status = %q, tier = %q, want %q, %q", *end.SubscriptionStatus, *end.SubscriptionTier, canceled, free)
	}
}

func TestPreserveStripeUpdateDuringOverride_noActiveOverride(t *testing.T) {
	past := time.Now().Add(-time.Hour).Format(time.RFC3339)
	users := map[string]*User{
		"no payment info":  {},
		"stripe":           {PaymentInfo: &PaymentInfo{CustomerId: "cus_test123"}},
		"expired override": {PaymentInfo: &PaymentInfo{CustomerId: PaymentCustomerIdOverride, ExpiresAt: past}},
	}
	for name, user := range users {
		update := &UserUpdate{PaymentInfo: &PaymentInfo{CustomerId: "cus_test123"}}
		if got := PreserveStripeUpdateDuringOverride(user, update, time.Now()); got != update {
			t.Fatalf("%s: got %+v, want the Stripe update unchanged", name, got)
		}
	}
}
