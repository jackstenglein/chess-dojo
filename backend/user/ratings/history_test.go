package ratings

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"reflect"
	"testing"
	"time"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

func serve(t *testing.T, host *string, handler http.HandlerFunc) {
	t.Helper()
	origGap := historyRequestGap
	historyRequestGap = 0
	t.Cleanup(func() { historyRequestGap = origGap })
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	original := *host
	*host = server.URL
	t.Cleanup(func() { *host = original })
}

func h(date string, rating int) database.RatingHistory {
	return database.RatingHistory{Date: date + "T00:00:00Z", Rating: rating}
}

func TestFetchLichessHistory_KeepsClassicalWeekly(t *testing.T) {
	serve(t, &lichessHost, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/user/someone/rating-history" {
			t.Errorf("unexpected path %s", r.URL.Path)
		}
		fmt.Fprint(w, `[
			{"name":"blitz","points":[[2020,0,1,1700]]},
			{"name":"classical","points":[[2020,0,6,1500],[2020,0,8,1510],[2020,0,14,1520],[2020,0,21,1520],[2020,1,3,1490]]}
		]`)
	})

	got, err := FetchLichessHistory("someone")
	if err != nil {
		t.Fatal(err)
	}
	// Jan 6 and 8 share a week, so 8 wins; Jan 21 repeats Jan 14; months are 0-based.
	want := []database.RatingHistory{h("2020-01-08", 1510), h("2020-01-14", 1520), h("2020-02-03", 1490)}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
}

func TestFetchFideHistory_ParsesPeriods(t *testing.T) {
	serve(t, &fideHost, func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.Header.Get("X-Requested-With") != "XMLHttpRequest" {
			w.WriteHeader(http.StatusOK)
			return
		}
		if r.URL.Query().Get("event") != "1503014" {
			t.Errorf("unexpected query %s", r.URL.RawQuery)
		}
		fmt.Fprint(w, "\xef\xbb\xbf"+`[{"date_2":"2003-Apr","rating":"2356"},{"date_2":"2003-Jul","rating":"2385"},{"date_2":"2003-Oct","rating":null}]`)
	})

	got, err := FetchFideHistory("1503014")
	if err != nil {
		t.Fatal(err)
	}
	want := []database.RatingHistory{h("2003-04-01", 2356), h("2003-07-01", 2385)}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
}

func TestFetchFideHistory_EmptyIsRetried(t *testing.T) {
	serve(t, &fideHost, func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, "\xef\xbb\xbf") })

	_, err := FetchFideHistory("1503014")
	var apiErr *errors.Error
	if !errors.As(err, &apiErr) || apiErr.Code != 500 {
		t.Errorf("expected a temporary error, got %v", err)
	}
}

func TestFetchLichessHistory_EmptyIsRetried(t *testing.T) {
	serve(t, &lichessHost, func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, "[]") })

	_, err := FetchLichessHistory("someone")
	var apiErr *errors.Error
	if !errors.As(err, &apiErr) || apiErr.Code != 500 {
		t.Errorf("expected a temporary error, got %v", err)
	}
}

func TestFetchLichessHistory_NoClassicalGames(t *testing.T) {
	serve(t, &lichessHost, func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, `[{"name":"blitz","points":[[2020,0,1,1700]]},{"name":"classical","points":[]}]`)
	})

	got, err := FetchLichessHistory("someone")
	if err != nil || len(got) != 0 {
		t.Errorf("expected no history and no error, got %v, %v", got, err)
	}
}

func TestWaitForHistoryTurn_SpacesRequestsToOneSite(t *testing.T) {
	var slept []time.Duration
	origSleep, origGap := sleepFunc, historyRequestGap
	sleepFunc = func(d time.Duration) { slept = append(slept, d) }
	historyRequestGap = time.Hour
	t.Cleanup(func() { sleepFunc, historyRequestGap = origSleep, origGap })

	waitForHistoryTurn("test-a")
	waitForHistoryTurn("test-b")
	waitForHistoryTurn("test-a")
	if len(slept) != 1 || slept[0] < 59*time.Minute {
		t.Errorf("expected one wait of about an hour, got %v", slept)
	}
}

func TestFetchUscfHistory_PagesAndKeepsRegular(t *testing.T) {
	serve(t, &uscfHost, func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Query().Get("Offset") {
		case "0":
			fmt.Fprint(w, `{"items":[
				{"endDate":"2024-03-10","ratingRecords":[{"postRating":1810,"ratingSource":"R"},{"postRating":1700,"ratingSource":"Q"}]},
				{"endDate":"2024-03-09","ratingRecords":[{"postRating":1790,"ratingSource":"R"}]}
			],"hasNextPage":true}`)
		case "2":
			fmt.Fprint(w, `{"items":[
				{"endDate":"2023-05-01","ratingRecords":[{"postRating":1600,"ratingSource":"B"}]},
				{"endDate":"2023-01-15","ratingRecords":[{"postRating":1750,"ratingSource":"R"}]}
			],"hasNextPage":false}`)
		default:
			t.Errorf("unexpected offset %s", r.URL.RawQuery)
		}
	})

	got, err := FetchUscfHistory("12345678")
	if err != nil {
		t.Fatal(err)
	}
	// March 9 and 10 share a week, so the later event wins; quick and blitz are skipped.
	want := []database.RatingHistory{h("2023-01-15", 1750), h("2024-03-10", 1810)}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
}

func TestMergeHistory(t *testing.T) {
	stored := []database.RatingHistory{h("2023-09-04", 1500), h("2023-09-11", 1510)}
	imported := []database.RatingHistory{h("2021-01-04", 1300), h("2022-06-06", 1400), h("2023-09-04", 9999), h("2024-01-01", 9999)}

	got := MergeHistory(stored, imported)
	want := []database.RatingHistory{h("2021-01-04", 1300), h("2022-06-06", 1400), h("2023-09-04", 1500), h("2023-09-11", 1510)}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}

	if again := MergeHistory(got, imported); !reflect.DeepEqual(again, want) {
		t.Errorf("merging twice changed the history: %v", again)
	}
	if empty := MergeHistory(nil, imported); !reflect.DeepEqual(empty, imported) {
		t.Errorf("expected the imported history when nothing is stored, got %v", empty)
	}
}
