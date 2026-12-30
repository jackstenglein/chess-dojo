package ratings

import (
	"fmt"
	"net/http"
	"net/url"
	"os"
	"sync"
	"time"

	"github.com/aws/aws-sdk-go/aws/session"
	"github.com/aws/aws-sdk-go/service/secretsmanager"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/log"
)

const lichessUserAgent = "ChessDojo (https://www.chessdojo.club)"
const lichessUnavailableMessage = "Lichess is not responding right now. Please try again in a few minutes."

// maxLichessAttempts is kept low because the profile update and tournament
// registration APIs wait for the lookup.
const maxLichessAttempts = 2
const lichessRetryDelay = 500 * time.Millisecond

// lichessAPIToken returns ChessDojo's Lichess API token, or an empty string if
// it is not available.
var lichessAPIToken = fetchLichessAPIToken

var cachedLichessToken struct {
	sync.Mutex
	value string
}

// fetchLichessAPIToken loads the token from Secrets Manager and caches it for the
// life of the process. A missing token is not fatal: requests continue anonymously.
func fetchLichessAPIToken() string {
	stage := os.Getenv("stage")
	if stage == "" {
		return ""
	}

	cachedLichessToken.Lock()
	defer cachedLichessToken.Unlock()
	if cachedLichessToken.value != "" {
		return cachedLichessToken.value
	}

	sess, err := session.NewSession()
	if err != nil {
		log.Errorf("Failed to create AWS session for the Lichess API token: %v", err)
		return ""
	}
	secretID := fmt.Sprintf("chess-dojo-%s-lichessApiToken", stage)
	result, err := secretsmanager.New(sess).GetSecretValue(&secretsmanager.GetSecretValueInput{
		SecretId: &secretID,
	})
	if err != nil || result.SecretString == nil {
		log.Errorf("Failed to get the Lichess API token: %v", err)
		return ""
	}
	cachedLichessToken.value = *result.SecretString
	return cachedLichessToken.value
}

// doLichess sends the request with ChessDojo's User-Agent and API token. If Lichess
// rejects the token itself, the request is sent again without it.
func doLichess(req *http.Request) (*http.Response, error) {
	req.Header.Set("User-Agent", lichessUserAgent)
	token := lichessAPIToken()
	if token == "" {
		return client.Do(req)
	}

	req.Header.Set("Authorization", "Bearer "+token)
	resp, err := client.Do(req)
	if err != nil || resp.StatusCode != http.StatusUnauthorized {
		return resp, err
	}
	resp.Body.Close()
	log.Errorf("Lichess rejected the API token; retrying without it")

	anonymous := req.Clone(req.Context())
	anonymous.Header.Del("Authorization")
	if req.GetBody != nil {
		if anonymous.Body, err = req.GetBody(); err != nil {
			return nil, err
		}
	}
	return client.Do(anonymous)
}

// getLichessUser requests the user's public data, retrying once if Lichess has a
// temporary failure. On success the caller owns the body.
func getLichessUser(username string) (*http.Response, error) {
	endpoint := fmt.Sprintf("%s/api/user/%s", lichessHost, url.PathEscape(username))

	for attempt := 1; ; attempt++ {
		req, err := http.NewRequest(http.MethodGet, endpoint, nil)
		if err != nil {
			return nil, errors.Wrap(500, "Temporary server error", "Failed to create lichess request", err)
		}

		resp, err := doLichess(req)
		if err == nil && resp.StatusCode == http.StatusOK {
			return resp, nil
		}
		if err == nil {
			resp.Body.Close()
			if resp.StatusCode == http.StatusNotFound {
				return nil, errors.Wrap(404, fmt.Sprintf("Unable to find Lichess username \"%s\"", username), "", ErrNotFound)
			}
			err = fmt.Errorf("lichess returned status `%d`", resp.StatusCode)
			if resp.StatusCode < 500 {
				// Trying again right away does not help with a rate limit or a refusal.
				return nil, errors.Wrap(503, lichessUnavailableMessage, "Failed to get lichess stats", err)
			}
		}
		if attempt >= maxLichessAttempts {
			return nil, errors.Wrap(503, lichessUnavailableMessage, "Failed to get lichess stats", err)
		}
		sleepFunc(lichessRetryDelay)
	}
}
