// Handles sending events to Google Analytics and the Meta Conversions API.
package analytics

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/log"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
	stripe "github.com/stripe/stripe-go/v81"
)

var pixelId = os.Getenv("metaPixelId")
var accessToken = os.Getenv("metaAccessToken")
var frontendHost = os.Getenv("frontendHost")
var gaMeasurementId = os.Getenv("gaMeasurementId")
var gaMeasurementApikey = os.Getenv("gaMeasurementApiKey")

// Emits a Purchase event to Google Analytics and the Meta Conversions API for the given CheckoutSession.
func PurchaseEvent(user *database.User, checkoutSession *stripe.CheckoutSession) {
	if err := gaPurchaseEvent(user, checkoutSession); err != nil {
		log.Errorf("Failed to log Google Analytics event: %v", err)
	}
	if err := metaPurchaseEvent(checkoutSession); err != nil {
		log.Errorf("Failed to log Meta analytics event: %v", err)
	}
}

// A request to send data to Google Analytics.
type gaRequest struct {
	ClientId       string                    `json:"client_id"`
	IpOverride     string                    `json:"ip_override"`
	UserAgent      string                    `json:"user_agent"`
	UserId         string                    `json:"user_id"`
	UserProperties map[string]gaUserProperty `json:"user_properties"`
	UserData       gaUserData                `json:"user_data"`
	Events         []gaBaseEvent             `json:"events"`
}

type gaUserProperty struct {
	Value string `json:"value"`
}

type gaUserData struct {
	Address Address `json:"address"`
}

type Address struct {
	City    string `json:"city"`
	Region  string `json:"region"`
	Country string `json:"country"`
}

// A base Google Analytics event.
type gaBaseEvent struct {
	Name   string `json:"name"`
	Params any    `json:"params"`
}

// The parameters for a Google Analytics purchase event.
// SessionId and EngagementTimeMsec attach the hit to the browser session.
// A hardcoded client id with neither field is what made every purchase Unassigned.
type gaPurchaseEventParams struct {
	Currency           string                `json:"currency"`
	Value              float32               `json:"value"`
	TransactionId      string                `json:"transaction_id"`
	SessionId          int64                 `json:"session_id,omitempty"`
	EngagementTimeMsec int                   `json:"engagement_time_msec"`
	DebugMode          int                   `json:"debug_mode,omitempty"`
	Items              []gaPurchaseEventItem `json:"items"`
}

type gaPurchaseEventItem struct {
	Id       string  `json:"item_id,omitempty"`
	Name     string  `json:"item_name"`
	Variant  string  `json:"item_variant,omitempty"`
	Price    float32 `json:"price"`
	Quantity int     `json:"quantity"`
}

var (
	gaClientIdPattern  = regexp.MustCompile(`^[0-9]{1,20}\.[0-9]{1,20}$`)
	gaSessionIdPattern = regexp.MustCompile(`^[0-9]{1,20}$`)
)

// CheckoutGaFields returns Stripe metadata that ties a later purchase event
// to the browser session that started checkout. Ids that are not GA's own
// format are dropped so a bad value cannot replace the real client id.
func CheckoutGaFields(clientId, sessionId string, debug bool) map[string]string {
	fields := map[string]string{}
	if gaClientIdPattern.MatchString(clientId) {
		fields["ga_client_id"] = clientId
	}
	if gaSessionIdPattern.MatchString(sessionId) {
		fields["ga_session_id"] = sessionId
	}
	if debug {
		fields["ga_debug"] = "1"
	}
	return fields
}

func getAddress(checkoutSession *stripe.CheckoutSession) Address {
	if checkoutSession == nil || checkoutSession.CustomerDetails == nil || checkoutSession.CustomerDetails.Address == nil {
		return Address{}
	}
	return Address{
		City:    checkoutSession.CustomerDetails.Address.City,
		Region:  checkoutSession.CustomerDetails.Address.State,
		Country: checkoutSession.CustomerDetails.Address.Country,
	}
}

// Emits a Purchase event to Google Analytics.
func gaPurchaseEvent(user *database.User, checkoutSession *stripe.CheckoutSession) error {
	request, err := gaPurchaseRequest(user, checkoutSession)
	if err != nil {
		return err
	}

	url := fmt.Sprintf(
		"https://www.google-analytics.com/mp/collect?measurement_id=%s&api_secret=%s",
		gaMeasurementId,
		gaMeasurementApikey,
	)
	body, err := json.Marshal(&request)
	if err != nil {
		return err
	}

	resp, err := http.Post(url, "application/json", bytes.NewBuffer(body))
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	log.Infof("Got response from Google Analytics: %v", resp)
	return nil
}

// gaPurchaseRequest builds the Measurement Protocol body for a subscription purchase.
// It refuses to send when the checkout has no browser client id. The previous
// constant client id put every sale in its own Unassigned session.
func gaPurchaseRequest(user *database.User, checkoutSession *stripe.CheckoutSession) (gaRequest, error) {
	if user == nil {
		return gaRequest{}, fmt.Errorf("user is nil")
	}
	if checkoutSession == nil {
		return gaRequest{}, fmt.Errorf("checkout session is nil")
	}

	clientId := checkoutSession.Metadata["ga_client_id"]
	if !gaClientIdPattern.MatchString(clientId) {
		return gaRequest{}, fmt.Errorf("checkout session %s is missing a GA client id", checkoutSession.ID)
	}

	params := gaPurchaseEventParams{
		Currency:           strings.ToUpper(string(checkoutSession.Currency)),
		Value:              float32(checkoutSession.AmountTotal) / 100,
		TransactionId:      checkoutSession.ID,
		EngagementTimeMsec: 1,
		Items: []gaPurchaseEventItem{
			{
				Id:       checkoutSession.Metadata["priceId"],
				Name:     subscriptionItemName(checkoutSession.Metadata["tier"]),
				Variant:  billingInterval(checkoutSession.Metadata["interval"]),
				Price:    float32(checkoutSession.AmountTotal) / 100,
				Quantity: 1,
			},
		},
	}
	if sessionId := checkoutSession.Metadata["ga_session_id"]; gaSessionIdPattern.MatchString(sessionId) {
		parsed, err := strconv.ParseInt(sessionId, 10, 64)
		if err != nil {
			log.Errorf("Checkout session %s has a GA session id that does not fit in an int64: %s", checkoutSession.ID, sessionId)
		} else {
			params.SessionId = parsed
		}
	} else {
		log.Errorf("Checkout session %s is missing a GA session id", checkoutSession.ID)
	}
	if checkoutSession.Metadata["ga_debug"] == "1" {
		params.DebugMode = 1
	}

	return gaRequest{
		ClientId:   clientId,
		IpOverride: checkoutSession.Metadata["ipAddress"],
		UserAgent:  checkoutSession.Metadata["userAgent"],
		UserId:     user.Username,
		UserProperties: map[string]gaUserProperty{
			"username":            {Value: user.Username},
			"dojo_cohort":         {Value: string(user.DojoCohort)},
			"subscription_status": {Value: string(user.GetSubscriptionStatus())},
			"subscription_tier":   {Value: string(user.GetSubscriptionTier())},
		},
		UserData: gaUserData{
			Address: getAddress(checkoutSession),
		},
		Events: []gaBaseEvent{
			{
				Name:   "purchase",
				Params: params,
			},
		},
	}, nil
}

func subscriptionItemName(tier string) string {
	switch database.SubscriptionTier(tier) {
	case database.SubscriptionTier_Lecture:
		return "Workshops"
	case database.SubscriptionTier_GameReview:
		return "Game & Profile Review"
	case database.SubscriptionTier_Basic, "":
		return "Core"
	default:
		return "Training Plan Subscription"
	}
}

func billingInterval(interval string) string {
	switch interval {
	case string(stripe.PriceRecurringIntervalMonth), string(stripe.PriceRecurringIntervalYear):
		return interval
	default:
		return ""
	}
}

type metaBaseEvent struct {
	EventName      string `json:"event_name"`
	EventTime      int    `json:"event_time"`
	ActionSource   string `json:"action_source"`
	EventSourceUrl string `json:"event_source_url"`
}

type metaUserData struct {
	UserAgent string `json:"client_user_agent"`
	Email     string `json:"em,omitempty"`
	IpAddress string `json:"client_ip_address,omitempty"`
}

type metaPurchaseCustomData struct {
	Currency string  `json:"currency"`
	Value    float32 `json:"value"`
}

type metaPurchaseEventRequest struct {
	metaBaseEvent
	UserData   metaUserData           `json:"user_data"`
	CustomData metaPurchaseCustomData `json:"custom_data"`
}

type metaRequest struct {
	Data []any `json:"data"`
}

// Emits a Purchase event to the Meta Conversions API.
func metaPurchaseEvent(checkoutSession *stripe.CheckoutSession) error {
	url := fmt.Sprintf("https://graph.facebook.com/v21.0/%s/events?access_token=%s", pixelId, accessToken)
	email := fmt.Sprintf("%x", sha256.Sum256([]byte(checkoutSession.CustomerDetails.Email)))
	request := metaRequest{
		Data: []any{
			metaPurchaseEventRequest{
				EventName:      "Purchase",
				EventTime:      int(time.Now().Unix()),
				ActionSource:   "website",
				EventSourceUrl: frontendHost,
				UserData: metaUserData{
					UserAgent: checkoutSession.Metadata["userAgent"],
					Email:     email,
					IpAddress: checkoutSession.Metadata["ipAddress"],
				},
				CustomData: metaPurchaseCustomData{
					Currency: string(checkoutSession.Currency),
					Value:    float32(checkoutSession.AmountTotal) / 100,
				},
			},
		},
	}

	body, err := json.Marshal(&request)
	if err != nil {
		return err
	}

	resp, err := http.Post(url, "application/json", bytes.NewBuffer(body))
	if err != nil {
		return err
	}

	log.Infof("Got response from Meta events: %v", resp)
	return nil
}
