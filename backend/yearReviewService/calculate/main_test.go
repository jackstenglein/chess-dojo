package main

import (
	"testing"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

func TestOwnerPlayedBlack(t *testing.T) {
	user := &database.User{
		DisplayName: "Dojo Player",
		Ratings: map[database.RatingSystem]*database.Rating{
			database.Lichess: {Username: "DojoAce"},
		},
	}

	blackGame := &database.Game{White: "opponent", Black: "dojoace"}
	if !ownerPlayedBlack(user, blackGame) {
		t.Fatal("expected owner to be Black from rating username")
	}

	whiteGame := &database.Game{White: "dojoace", Black: "opponent"}
	if ownerPlayedBlack(user, whiteGame) {
		t.Fatal("expected owner to be White from rating username")
	}

	headerGame := &database.Game{
		Headers: map[string]string{"White": "Opponent", "Black": "DojoAce"},
	}
	if !ownerPlayedBlack(user, headerGame) {
		t.Fatal("expected owner to be Black from PGN headers")
	}

	displayGame := &database.Game{White: "opponent", Black: "dojo player"}
	if !ownerPlayedBlack(user, displayGame) {
		t.Fatal("expected owner to be Black from display name")
	}

	unknownGame := &database.Game{White: "alice", Black: "bob"}
	if ownerPlayedBlack(user, unknownGame) {
		t.Fatal("expected unmatched games to default to White")
	}
}

func TestRatingAtYearEnd(t *testing.T) {
	history := []database.RatingHistory{
		{Date: "2024-12-30T00:00:00Z", Rating: 1400},
		{Date: "2025-06-01T00:00:00Z", Rating: 1450},
		{Date: "2025-12-31T00:00:00Z", Rating: 1500},
		{Date: "2026-03-01T00:00:00Z", Rating: 1600},
	}

	if got := ratingAtYearEnd(history, 1700); got != 1500 {
		t.Fatalf("ratingAtYearEnd with later history = %d; want 1500", got)
	}

	inYear := history[:3]
	if got := ratingAtYearEnd(inYear, 1510); got != 1510 {
		t.Fatalf("ratingAtYearEnd without later history = %d; want live rating 1510", got)
	}

	if got := ratingAtYearEnd(nil, 1510); got != 1510 {
		t.Fatalf("ratingAtYearEnd with empty history = %d; want 1510", got)
	}
}

func TestClipHistory(t *testing.T) {
	history := []database.RatingHistory{
		{Date: "2024-12-30T00:00:00Z", Rating: 1400},
		{Date: "2025-06-01T00:00:00Z", Rating: 1450},
		{Date: "2025-12-31T00:00:00Z", Rating: 1500},
		{Date: "2026-03-01T00:00:00Z", Rating: 1600},
	}

	clipped := clipHistory(history, 0, END_DATE)
	if len(clipped) != 3 {
		t.Fatalf("clipHistory length = %d; want 3", len(clipped))
	}
	if clipped[len(clipped)-1].Rating != 1500 {
		t.Fatalf("clipHistory last rating = %d; want 1500", clipped[len(clipped)-1].Rating)
	}
}

func TestInPeriod(t *testing.T) {
	if !inPeriod("2025-01-01T00:00:00Z") {
		t.Fatal("expected start of period to be included")
	}
	if !inPeriod("2025-12-31T23:59:59Z") {
		t.Fatal("expected end of period to be included")
	}
	if inPeriod("2024-12-31T23:59:59Z") {
		t.Fatal("expected previous year to be excluded")
	}
	if inPeriod("2026-01-01T00:00:00Z") {
		t.Fatal("expected next year to be excluded")
	}
}

func TestProcessRatingsUsesYearEndRating(t *testing.T) {
	user := &database.User{
		Username:     "alice",
		RatingSystem: database.Lichess,
		DojoCohort:   "1200-1300",
		UpdatedAt:    "2025-12-01T00:00:00Z",
		Ratings: map[database.RatingSystem]*database.Rating{
			database.Lichess: {Username: "alice", CurrentRating: 1800},
		},
		RatingHistories: map[database.RatingSystem][]database.RatingHistory{
			database.Lichess: {
				{Date: "2024-12-15T00:00:00Z", Rating: 1600},
				{Date: "2025-07-01T00:00:00Z", Rating: 1650},
				{Date: "2025-12-20T00:00:00Z", Rating: 1700},
				{Date: "2026-04-01T00:00:00Z", Rating: 1800},
			},
		},
	}
	review := &database.YearReview{
		CurrentCohort: "1200-1300",
		Ratings:       map[database.RatingSystem]*database.YearReviewRatingData{},
	}

	processRatings(user, review)

	data := review.Ratings[database.Lichess]
	if data == nil {
		t.Fatal("expected Lichess rating data")
	}
	if data.StartRating != 1600 {
		t.Fatalf("start rating = %d; want 1600", data.StartRating)
	}
	if data.CurrentRating.Value != 1700 {
		t.Fatalf("year-end rating = %d; want 1700", data.CurrentRating.Value)
	}
	if data.RatingChange != 100 {
		t.Fatalf("rating change = %d; want 100", data.RatingChange)
	}
	if len(data.History) != 3 {
		t.Fatalf("history length = %d; want 3", len(data.History))
	}
}

func TestSetPercentilesPreferredAndPublished(t *testing.T) {
	percentiles.ratings[PREFERRED] = map[database.DojoCohort][]float32{
		database.AllCohorts: {1100, 1200, 1300},
		"1200-1300":         {1200, 1300},
	}
	percentiles.ratings[string(database.Lichess)] = map[database.DojoCohort][]float32{
		database.AllCohorts: {1600, 1700, 1800},
		"1200-1300":         {1700, 1800},
	}
	percentiles.published = map[database.DojoCohort][]float32{
		database.AllCohorts: {1, 2, 4},
		"1200-1300":         {2, 4},
	}

	review := &database.YearReview{
		CurrentCohort: "1200-1300",
		Ratings: map[database.RatingSystem]*database.YearReviewRatingData{
			database.Lichess: {
				IsPreferred: true,
				CurrentRating: database.YearReviewIntData{
					Value: 1700,
				},
			},
		},
		Total: database.YearReviewData{
			Games: database.YearReviewGamesData{
				Published: database.YearReviewIntData{Value: 2},
			},
		},
	}

	setPercentiles(review)

	normalized := getNormalizedRating(1700, database.Lichess)
	wantPreferred := calculatePercentile([]float32{1100, 1200, 1300}, normalized)
	if review.Ratings[database.Lichess].CurrentRating.Percentile != wantPreferred {
		t.Fatalf("preferred percentile = %v; want %v from normalized rating %v",
			review.Ratings[database.Lichess].CurrentRating.Percentile, wantPreferred, normalized)
	}

	rawPercentile := calculatePercentile([]float32{1100, 1200, 1300}, 1700)
	if review.Ratings[database.Lichess].CurrentRating.Percentile == rawPercentile && rawPercentile != wantPreferred {
		t.Fatal("preferred percentile still used the raw rating")
	}

	if review.Total.Games.Published.Percentile != calculatePercentile([]float32{1, 2, 4}, 2) {
		t.Fatalf("published percentile = %v; want %v",
			review.Total.Games.Published.Percentile, calculatePercentile([]float32{1, 2, 4}, 2))
	}
	if review.Total.Games.Published.CohortPercentile != calculatePercentile([]float32{2, 4}, 2) {
		t.Fatalf("published cohort percentile = %v; want %v",
			review.Total.Games.Published.CohortPercentile, calculatePercentile([]float32{2, 4}, 2))
	}
}

func TestProcessRatingsIncludesRatingWithoutHistory(t *testing.T) {
	user := &database.User{
		Username:     "bob",
		RatingSystem: database.Chesscom,
		Ratings: map[database.RatingSystem]*database.Rating{
			database.Chesscom: {Username: "bob", StartRating: 1400, CurrentRating: 1500},
		},
	}
	review := &database.YearReview{
		CurrentCohort: "1200-1300",
		Ratings:       map[database.RatingSystem]*database.YearReviewRatingData{},
	}

	processRatings(user, review)

	data := review.Ratings[database.Chesscom]
	if data == nil {
		t.Fatal("expected Chess.com rating data even without history")
	}
	if !data.IsPreferred {
		t.Fatal("expected Chess.com to be marked preferred")
	}
	if data.StartRating != 1400 {
		t.Fatalf("start rating = %d; want fallback StartRating 1400", data.StartRating)
	}
	if data.CurrentRating.Value != 1500 {
		t.Fatalf("year-end rating = %d; want 1500", data.CurrentRating.Value)
	}
	if data.RatingChange != 100 {
		t.Fatalf("rating change = %d; want 100", data.RatingChange)
	}
}

func TestStartRatingForPeriodKeepsZeroAndDoesNotUseMissingSentinel(t *testing.T) {
	history := []database.RatingHistory{
		{Date: "2024-12-15T00:00:00Z", Rating: 0},
		{Date: "2025-07-01T00:00:00Z", Rating: 1200},
	}

	start, idx := startRatingForPeriod(history, 1100, 1200)
	if start != 0 {
		t.Fatalf("start rating = %d; want real 0 from history", start)
	}
	if idx != 0 {
		t.Fatalf("start index = %d; want 0", idx)
	}

	start, idx = startRatingForPeriod(nil, 0, 1500)
	if start != 1500 {
		t.Fatalf("empty history start rating = %d; want year-end 1500", start)
	}
	if idx != 0 {
		t.Fatalf("empty history start index = %d; want 0", idx)
	}
}

func TestCohortAtYearEnd(t *testing.T) {
	graduations := []database.Graduation{
		{CreatedAt: "2025-06-01T00:00:00Z", PreviousCohort: "1100-1200", NewCohort: "1200-1300"},
		{CreatedAt: "2026-03-01T00:00:00Z", PreviousCohort: "1200-1300", NewCohort: "1300-1400"},
		{CreatedAt: "2026-09-01T00:00:00Z", PreviousCohort: "1300-1400", NewCohort: "1400-1500"},
	}

	if got := cohortAtYearEnd("1400-1500", graduations); got != "1200-1300" {
		t.Fatalf("cohortAtYearEnd = %s; want 1200-1300", got)
	}
	if got := cohortAtYearEnd("1200-1300", graduations[:1]); got != "1200-1300" {
		t.Fatalf("cohortAtYearEnd without later graduations = %s; want current cohort", got)
	}
}

func TestGetNormalizedRatingMatchesCurrentChesscomBoundary(t *testing.T) {
	// Chess.com 500 is the top of 0-300 in the current tables, so it should
	// normalize to 300 rather than interpolating with the old 550 boundary.
	if got := getNormalizedRating(500, database.Chesscom); got != 300 {
		t.Fatalf("getNormalizedRating(500, Chesscom) = %v; want 300", got)
	}
}
