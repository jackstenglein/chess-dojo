package ratings

import (
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
)

func stubLichessToken(t *testing.T, token string) {
	t.Helper()
	originalToken, originalSleep := lichessAPIToken, sleepFunc
	t.Cleanup(func() { lichessAPIToken, sleepFunc = originalToken, originalSleep })
	lichessAPIToken = func() string { return token }
	sleepFunc = func(time.Duration) {}
}

func TestFetchLichessRating_SendsTokenAndUserAgent(t *testing.T) {
	stubLichessToken(t, "test-token")
	setupLichess(t, func(w http.ResponseWriter, r *http.Request) {
		if got := r.Header.Get("Authorization"); got != "Bearer test-token" {
			t.Errorf("unexpected Authorization header %q", got)
		}
		if got := r.Header.Get("User-Agent"); got != lichessUserAgent {
			t.Errorf("unexpected User-Agent %q", got)
		}
		if r.URL.Path != "/api/user/player" {
			t.Errorf("unexpected path %q", r.URL.Path)
		}
		_, _ = w.Write([]byte(`{"id": "player", "perfs": {"classical": {"rating": 1800, "games": 10, "rd": 45}}}`))
	})

	rating, err := FetchLichessRating(" player ")
	if err != nil || rating.CurrentRating != 1800 {
		t.Fatalf("expected rating 1800, got %+v, %v", rating, err)
	}
}

func TestFetchLichessRating_Errors(t *testing.T) {
	tests := []struct {
		status, wantCode, wantCalls int
		wantMessage                 string
	}{
		{404, 404, 1, "Unable to find Lichess username \"player\""},
		{403, 503, 1, lichessUnavailableMessage},
		{429, 503, 1, lichessUnavailableMessage},
		{502, 503, maxLichessAttempts, lichessUnavailableMessage},
	}
	for _, tc := range tests {
		t.Run(http.StatusText(tc.status), func(t *testing.T) {
			stubLichessToken(t, "")
			calls := 0
			setupLichess(t, func(w http.ResponseWriter, r *http.Request) {
				calls++
				w.WriteHeader(tc.status)
			})

			_, err := FetchLichessRating("player")
			var apiErr *errors.Error
			if !errors.As(err, &apiErr) || apiErr.Code != tc.wantCode || apiErr.PublicMessage != tc.wantMessage {
				t.Errorf("unexpected error %v", err)
			}
			if errors.Is(err, ErrNotFound) != (tc.status == 404) {
				t.Errorf("unexpected ErrNotFound match for status %d", tc.status)
			}
			if calls != tc.wantCalls {
				t.Errorf("expected %d calls, got %d", tc.wantCalls, calls)
			}
		})
	}
}

func TestFetchLichessRating_RetriesTemporaryFailure(t *testing.T) {
	stubLichessToken(t, "")
	calls := 0
	setupLichess(t, func(w http.ResponseWriter, r *http.Request) {
		if calls++; calls == 1 {
			w.WriteHeader(502)
			return
		}
		_, _ = w.Write([]byte(`{"perfs": {"classical": {"rating": 1800}}}`))
	})
	if rating, err := FetchLichessRating("player"); err != nil || rating.CurrentRating != 1800 {
		t.Fatalf("expected rating 1800, got %+v, %v", rating, err)
	}
}

func TestFetchBulkLichessRatings_FallsBackWhenTokenRejected(t *testing.T) {
	stubLichessToken(t, "expired")
	setupLichess(t, func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		body, _ := io.ReadAll(r.Body)
		if strings.TrimSpace(string(body)) != "user1,user2" {
			t.Errorf("unexpected body on second request: %q", body)
		}
		_, _ = w.Write([]byte(`[{"id": "user1"}, {"id": "user2"}]`))
	})
	result, err := FetchBulkLichessRatings([]string{"user1", "user2"})
	if err != nil || len(result) != 2 {
		t.Fatalf("expected 2 users, got %+v, %v", result, err)
	}
}
