package main

import (
	"testing"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

func validRequest(section string) *RegisterRequest {
	return &RegisterRequest{
		DisplayName:     "Player",
		Email:           "player@example.com",
		LichessUsername: " player ",
		DiscordUsername: "player",
		DiscordId:       "1",
		Region:          "A",
		Section:         section,
	}
}

func stubRating(t *testing.T, rating *database.Rating, err error) {
	t.Helper()
	original := fetchLichessRating
	t.Cleanup(func() { fetchLichessRating = original })
	fetchLichessRating = func(username string) (*database.Rating, error) {
		if username != "player" {
			t.Errorf("expected trimmed username, got %q", username)
		}
		return rating, err
	}
}

func TestCheckRequest_LichessFailureIsReturned(t *testing.T) {
	want := errors.New(503, "Lichess is not responding", "")
	stubRating(t, nil, want)
	for _, section := range []string{"Open", "U1900"} {
		if err := checkRequest(validRequest(section)); err != want {
			t.Errorf("section %s: expected %v, got %v", section, want, err)
		}
	}
}

func TestCheckRequest_Rating(t *testing.T) {
	stubRating(t, &database.Rating{CurrentRating: 1950}, nil)
	if err := checkRequest(validRequest("U1900")); err == nil {
		t.Error("expected an error for a 1950 player in the U1900 section")
	}
	req := validRequest("Open")
	if err := checkRequest(req); err != nil || req.LichessRating != 1950 {
		t.Errorf("expected rating 1950 and no error, got %d, %v", req.LichessRating, err)
	}
}
