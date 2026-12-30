package ratings

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

// HistoryFetchFunc returns a player's past ratings, oldest first.
type HistoryFetchFunc func(id string) ([]database.RatingHistory, error)

// HistoryFetchFuncs lists the rating systems whose past ratings can be imported.
var HistoryFetchFuncs = map[database.RatingSystem]HistoryFetchFunc{
	database.Lichess: FetchLichessHistory,
	database.Fide:    FetchFideHistory,
	database.Uscf:    FetchUscfHistory,
}

var fideHost = "https://ratings.fide.com"
var uscfHost = "https://ratings-api.uschess.org"

// uscfMaxPages caps how many pages of rated sections are read for one member.
const uscfMaxPages = 30

type datedRating struct {
	date   time.Time
	rating int
}

// toHistory sorts the ratings by date and keeps the last one of each week, and
// only when it differs from the one before, matching the weekly snapshots the
// nightly update stores.
func toHistory(points []datedRating) []database.RatingHistory {
	sort.SliceStable(points, func(i, j int) bool { return points[i].date.Before(points[j].date) })

	var weekly []datedRating
	for _, p := range points {
		if p.rating <= 0 {
			continue
		}
		if n := len(weekly); n > 0 && sameWeek(weekly[n-1].date, p.date) {
			weekly[n-1] = p
		} else {
			weekly = append(weekly, p)
		}
	}

	history := make([]database.RatingHistory, 0, len(weekly))
	for _, p := range weekly {
		if n := len(history); n > 0 && history[n-1].Rating == p.rating {
			continue
		}
		history = append(history, database.RatingHistory{Date: p.date.UTC().Format(time.RFC3339), Rating: p.rating})
	}
	return history
}

func sameWeek(a, b time.Time) bool {
	ay, aw := a.ISOWeek()
	by, bw := b.ISOWeek()
	return ay == by && aw == bw
}

// MergeHistory adds the imported ratings that come before the first stored one.
// Stored ratings are never changed, so importing twice changes nothing.
func MergeHistory(stored, imported []database.RatingHistory) []database.RatingHistory {
	if len(stored) == 0 {
		return imported
	}
	first, err := time.Parse(time.RFC3339, stored[0].Date)
	if err != nil {
		return stored
	}

	var earlier []database.RatingHistory
	for _, h := range imported {
		date, err := time.Parse(time.RFC3339, h.Date)
		if err != nil || !date.Before(first) {
			break
		}
		earlier = append(earlier, h)
	}
	if len(earlier) == 0 {
		return stored
	}
	return append(earlier, stored...)
}

// historyRequestGap is the least time between two rating history requests to
// the same site. FIDE and lichess answer with empty histories when asked too
// quickly.
var historyRequestGap = 2 * time.Second

var lastHistoryRequest = struct {
	sync.Mutex
	at map[string]time.Time
}{at: map[string]time.Time{}}

// waitForHistoryTurn sleeps until historyRequestGap has passed since the last
// history request to the same site.
func waitForHistoryTurn(name string) {
	lastHistoryRequest.Lock()
	defer lastHistoryRequest.Unlock()
	if wait := historyRequestGap - time.Since(lastHistoryRequest.at[name]); wait > 0 {
		sleepFunc(wait)
	}
	lastHistoryRequest.at[name] = time.Now()
}

func getHistory(req *http.Request, name string) ([]byte, error) {
	waitForHistoryTurn(name)
	do := client.Do
	if name == "lichess" {
		do = doLichess
	}
	resp, err := do(req)
	if err != nil {
		return nil, errors.Wrap(500, "Temporary server error", fmt.Sprintf("Failed to get %s rating history", name), err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, errors.New(ratingResponseErrorCode(resp.StatusCode), fmt.Sprintf("Invalid request: %s returned status `%d` for rating history", name, resp.StatusCode), "")
	}
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, errors.Wrap(500, "Temporary server error", fmt.Sprintf("Failed to read %s rating history", name), err)
	}
	return body, nil
}

type lichessHistoryPerf struct {
	Name string `json:"name"`
	// Each point is [year, month (0-11), day, rating].
	Points [][4]int `json:"points"`
}

// FetchLichessHistory returns the player's classical rating history, the same
// rating the nightly update tracks.
// See https://lichess.org/api#tag/users/GET/api/user/{username}/rating-history
func FetchLichessHistory(username string) ([]database.RatingHistory, error) {
	req, err := http.NewRequest(http.MethodGet, fmt.Sprintf("%s/api/user/%s/rating-history", lichessHost, username), nil)
	if err != nil {
		return nil, errors.Wrap(500, "Temporary server error", "Failed to create lichess request", err)
	}
	body, err := getHistory(req, "lichess")
	if err != nil {
		return nil, err
	}

	var perfs []lichessHistoryPerf
	if err := json.Unmarshal(body, &perfs); err != nil {
		return nil, errors.Wrap(500, "Temporary server error", "Failed to read lichess rating history", err)
	}
	if len(perfs) == 0 {
		// Every account lists its variants, so an empty list means lichess
		// held the history back, such as when rate limiting.
		return nil, errors.New(500, "Temporary server error", "Lichess returned an empty rating history")
	}

	var points []datedRating
	for _, perf := range perfs {
		if !strings.EqualFold(perf.Name, "classical") {
			continue
		}
		for _, p := range perf.Points {
			points = append(points, datedRating{
				date:   time.Date(p[0], time.Month(p[1]+1), p[2], 0, 0, 0, 0, time.UTC),
				rating: p[3],
			})
		}
	}
	return toHistory(points), nil
}

type fideHistoryPeriod struct {
	// The rating period, such as "2003-Apr".
	Date   string `json:"date_2"`
	Rating string `json:"rating"`
}

// FetchFideHistory returns the player's standard rating for each FIDE rating
// period, from the chart data on the player's ratings.fide.com page.
func FetchFideHistory(id string) ([]database.RatingHistory, error) {
	req, err := http.NewRequest(http.MethodPost, fmt.Sprintf("%s/a_chart_data.phtml?event=%s&period=0", fideHost, id), nil)
	if err != nil {
		return nil, errors.Wrap(500, "Temporary server error", "Failed to create FIDE request", err)
	}
	// The endpoint returns nothing without it.
	req.Header.Set("X-Requested-With", "XMLHttpRequest")
	body, err := getHistory(req, "FIDE")
	if err != nil {
		return nil, err
	}

	// The response starts with a byte order mark. It is empty both for unknown
	// IDs and when FIDE is rate limiting, so treat empty as worth retrying.
	body = bytes.TrimSpace(bytes.TrimPrefix(body, []byte("\xef\xbb\xbf")))
	if len(body) == 0 {
		return nil, errors.New(500, "Temporary server error", "FIDE returned an empty rating history")
	}

	var periods []fideHistoryPeriod
	if err := json.Unmarshal(body, &periods); err != nil {
		return nil, errors.Wrap(500, "Temporary server error", "Failed to read FIDE rating history", err)
	}

	var points []datedRating
	for _, p := range periods {
		date, err := time.Parse("2006-Jan", p.Date)
		if err != nil {
			continue
		}
		rating, err := strconv.Atoi(p.Rating)
		if err != nil {
			continue
		}
		points = append(points, datedRating{date: date, rating: rating})
	}
	return toHistory(points), nil
}

type uscfSectionsResponse struct {
	Items []struct {
		EndDate       string `json:"endDate"`
		RatingRecords []struct {
			PostRating   int    `json:"postRating"`
			RatingSource string `json:"ratingSource"`
		} `json:"ratingRecords"`
	} `json:"items"`
	PageSize    int  `json:"pageSize"`
	HasNextPage bool `json:"hasNextPage"`
}

// FetchUscfHistory returns the member's regular rating after each rated event.
func FetchUscfHistory(id string) ([]database.RatingHistory, error) {
	var points []datedRating
	offset := 0
	for page := 0; page < uscfMaxPages; page++ {
		req, err := http.NewRequest(http.MethodGet, fmt.Sprintf("%s/api/v1/members/%s/sections?Offset=%d", uscfHost, id, offset), nil)
		if err != nil {
			return nil, errors.Wrap(500, "Temporary server error", "Failed to create USCF request", err)
		}
		body, err := getHistory(req, "USCF")
		if err != nil {
			return nil, err
		}

		var resp uscfSectionsResponse
		if err := json.Unmarshal(body, &resp); err != nil {
			return nil, errors.Wrap(500, "Temporary server error", "Failed to read USCF rating history", err)
		}

		for _, section := range resp.Items {
			date, err := time.Parse(time.DateOnly, section.EndDate)
			if err != nil {
				continue
			}
			for _, record := range section.RatingRecords {
				// Dual-rated sections have a record for both the regular and quick ratings.
				if record.RatingSource == "R" {
					points = append(points, datedRating{date: date, rating: record.PostRating})
				}
			}
		}

		if !resp.HasNextPage || len(resp.Items) == 0 {
			break
		}
		offset += len(resp.Items)
	}

	// Sections come newest first. Put them oldest first, so that of two events
	// ending the same week the later one is kept.
	for i, j := 0, len(points)-1; i < j; i, j = i+1, j-1 {
		points[i], points[j] = points[j], points[i]
	}
	return toHistory(points), nil
}
