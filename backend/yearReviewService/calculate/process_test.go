package main

import (
	"fmt"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

type fakeCalculateRepository struct {
	mu               sync.Mutex
	timelineStarts   []string
	timelineEnds     []string
	graduationOwners []string
	gameOwners       []string
	failGamesFor     string
	inFlight         atomic.Int32
	maxInFlight      atomic.Int32
	delay            time.Duration
}

func (f *fakeCalculateRepository) ScanYearReviewUsers(startKey string) ([]*database.User, string, error) {
	return nil, "", nil
}

func (f *fakeCalculateRepository) ScanRequirements(cohort database.DojoCohort, startKey string) ([]*database.Requirement, string, error) {
	return nil, "", nil
}

func (f *fakeCalculateRepository) ListYearReviewGraduationsByOwner(username, startKey string) ([]database.Graduation, string, error) {
	f.trackCall()
	defer f.doneCall()
	f.mu.Lock()
	f.graduationOwners = append(f.graduationOwners, username)
	f.mu.Unlock()
	return []database.Graduation{
		{Username: username, PreviousCohort: "1100-1200", NewCohort: "1200-1300", CreatedAt: "2025-06-01T00:00:00Z"},
	}, "", nil
}

func (f *fakeCalculateRepository) ListGamesByOwner(isOwner bool, owner, startDate, endDate, startKey string) ([]*database.Game, string, error) {
	f.trackCall()
	defer f.doneCall()
	f.mu.Lock()
	f.gameOwners = append(f.gameOwners, owner)
	f.mu.Unlock()
	if owner == f.failGamesFor {
		return nil, "", fmt.Errorf("games failed")
	}
	return []*database.Game{
		{
			Id:      "2025.04.12_game",
			White:   owner,
			Black:   "opponent",
			Headers: map[string]string{"Result": "1-0"},
		},
	}, "", nil
}

func (f *fakeCalculateRepository) ListTimelineEntriesForYearReview(owner, startDate, endDate, startKey string) ([]*database.TimelineEntry, string, error) {
	f.trackCall()
	defer f.doneCall()
	f.mu.Lock()
	f.timelineStarts = append(f.timelineStarts, startDate)
	f.timelineEnds = append(f.timelineEnds, endDate)
	f.mu.Unlock()
	return []*database.TimelineEntry{
		{
			TimelineEntryKey:    database.TimelineEntryKey{Owner: owner, Id: "2024-12-20_old"},
			Date:                "2025-01-05T00:00:00Z",
			RequirementId:       "tactics",
			RequirementName:     "Tactics",
			RequirementCategory: "Tactics",
			Cohort:              "1200-1300",
			DojoPoints:          4,
			MinutesSpent:        30,
		},
		{
			TimelineEntryKey:    database.TimelineEntryKey{Owner: owner, Id: "2025-06-01_moved"},
			Date:                "2026-01-02T00:00:00Z",
			RequirementId:       "tactics",
			RequirementName:     "Tactics",
			RequirementCategory: "Tactics",
			Cohort:              "1200-1300",
			DojoPoints:          9,
			MinutesSpent:        90,
		},
	}, "", nil
}

func (f *fakeCalculateRepository) PutYearReviews(reviews []*database.YearReview) (int, error) {
	return len(reviews), nil
}

func (f *fakeCalculateRepository) trackCall() {
	current := f.inFlight.Add(1)
	for {
		max := f.maxInFlight.Load()
		if current <= max || f.maxInFlight.CompareAndSwap(max, current) {
			break
		}
	}
	if f.delay > 0 {
		time.Sleep(f.delay)
	}
}

func (f *fakeCalculateRepository) doneCall() {
	f.inFlight.Add(-1)
}

func testUser(username string) *database.User {
	return &database.User{
		Username:          username,
		DisplayName:       username,
		HasCreatedProfile: true,
		DojoCohort:        "1200-1300",
		CreatedAt:         "2024-01-01T00:00:00Z",
		UpdatedAt:         "2025-11-01T00:00:00Z",
		RatingSystem:      database.Lichess,
		Ratings: map[database.RatingSystem]*database.Rating{
			database.Lichess: {Username: username, CurrentRating: 1250, StartRating: 1200},
		},
	}
}

func TestCollectReviewsProcessesUsersConcurrently(t *testing.T) {
	original := repository
	fake := &fakeCalculateRepository{delay: 20 * time.Millisecond}
	repository = fake
	t.Cleanup(func() {
		repository = original
	})

	users := []*database.User{testUser("alice"), testUser("bob"), testUser("carol"), testUser("dave")}
	reviews := collectReviews(users, map[string]*database.Requirement{}, 4)
	if len(reviews) != 4 {
		t.Fatalf("reviews = %d; want 4", len(reviews))
	}
	if fake.maxInFlight.Load() < 2 {
		t.Fatalf("max in-flight Dynamo calls = %d; want concurrent processing", fake.maxInFlight.Load())
	}
	for _, start := range fake.timelineStarts {
		if start != START_DATE {
			t.Fatalf("timeline start = %s; want %s", start, START_DATE)
		}
	}
	for _, end := range fake.timelineEnds {
		if end != END_DATE {
			t.Fatalf("timeline end = %s; want %s", end, END_DATE)
		}
	}
}

func TestCollectReviewsSkipsFailedUsers(t *testing.T) {
	original := repository
	repository = &fakeCalculateRepository{failGamesFor: "bob"}
	t.Cleanup(func() {
		repository = original
	})

	reviews := collectReviews([]*database.User{testUser("alice"), testUser("bob")}, map[string]*database.Requirement{}, 2)
	if len(reviews) != 1 {
		t.Fatalf("reviews = %d; want 1", len(reviews))
	}
	if reviews[0].Username != "alice" {
		t.Fatalf("remaining review = %s; want alice", reviews[0].Username)
	}
}

func TestProcessUserUsesEditedTimelineDates(t *testing.T) {
	original := repository
	repository = &fakeCalculateRepository{}
	t.Cleanup(func() {
		repository = original
	})

	review, err := processUser(testUser("alice"), map[string]*database.Requirement{})
	if err != nil {
		t.Fatalf("processUser error: %v", err)
	}
	if review.Total.DojoPoints.Total.Value != 4 {
		t.Fatalf("dojo points = %v; want 4 from the entry dated into 2025", review.Total.DojoPoints.Total.Value)
	}
	if review.Total.MinutesSpent.Total.Value != 30 {
		t.Fatalf("minutes = %d; want 30 from the entry dated into 2025", review.Total.MinutesSpent.Total.Value)
	}
	if review.Total.Games.Total.Value != 1 {
		t.Fatalf("games = %d; want 1", review.Total.Games.Total.Value)
	}
	if len(review.Graduations) != 1 || review.Graduations[0] != "1100-1200" {
		t.Fatalf("graduations = %v; want [1100-1200]", review.Graduations)
	}
}
