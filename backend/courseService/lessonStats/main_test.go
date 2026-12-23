package main

import (
	"bytes"
	"context"
	stdlog "log"
	"os"
	"strings"
	"testing"

	"github.com/google/go-cmp/cmp"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/log"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/courseService/coursetest"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

const (
	reportId  = "3f0f3c0e-9d1c-4b52-8a55-0d6f0f6a4b11"
	lessonPgn = "1. e4 (1. d4 d5 2. c4) 1... e5 2. Nf3 *"
)

// A recorder counts reports in memory with the same rows and names as the table.
type recorder struct {
	*coursetest.Repository
	ids    []string
	counts map[string]int
}

func (r *recorder) RecordLessonReport(courseType, id string, report *database.LessonReport) error {
	r.ids = append(r.ids, report.Id)
	for _, row := range report.Counters() {
		step := "lesson"
		if row.Path != nil {
			step = "[" + *row.Path + "]"
		}
		for _, name := range row.Names {
			r.counts[strings.Join([]string{courseType, id, report.Item, step, name}, " ")]++
		}
	}
	return nil
}

// Reuse the access tests' course permissions with a single lesson.
func recorderWith(t *testing.T, cases *coursetest.Cases, name string) (*recorder, database.Course) {
	t.Helper()
	course := cases.Course(t, name)
	course.DefaultMode = "lesson"
	course.Chapters = []*database.Chapter{{Modules: []*database.CourseModule{{Id: "m1", Pgns: []string{lessonPgn}}}}}
	r := &recorder{Repository: cases.Repository(t), counts: map[string]int{}}
	r.Store(course)
	return r, course
}

func post(t *testing.T, r *recorder, username, courseType, id, body string) api.Response {
	t.Helper()
	original := repository
	repository = r
	t.Cleanup(func() { repository = original })

	req := coursetest.Request(username)
	req.PathParameters = map[string]string{"type": courseType, "id": id}
	req.Body = body
	resp, err := handler(context.Background(), req)
	if err != nil {
		t.Fatal(err)
	}
	return resp
}

func reportOf(fields string) string {
	return `{"id":"` + reportId + `","item":"m1/0",` + fields + `}`
}

func TestReportsAddUp(t *testing.T) {
	r, course := recorderWith(t, coursetest.LoadCases(t), "dojoCourse")
	reports := []struct{ caller, id, fields string }{
		{"memberA", "00000000-0000-4000-8000-000000000001", `"turn":{"path":"","wrong":[],"answer":{"move":"e2e4","kind":"right"}}`},
		{"memberB", "00000000-0000-4000-8000-000000000002", `"turn":{"path":"","wrong":["h2h4","a2a3"],"answer":{"move":"d2d4","kind":"accepted"},"hint":"user","solutionShown":true}`},
		{"memberB", "00000000-0000-4000-8000-000000000003", `"turn":{"path":"","wrong":["h2h4"],"hint":"auto"}`},
		{"memberA", "00000000-0000-4000-8000-000000000004", `"turn":{"path":"e2e4 e7e5","wrong":[],"answer":{"move":"g1f3","kind":"right"}},"completed":true`},
		{"memberB", "00000000-0000-4000-8000-000000000005", `"completed":true`},
	}
	var ids []string
	for _, report := range reports {
		body := `{"id":"` + report.id + `","item":"m1/0",` + report.fields + `}`
		coursetest.CheckResponse(t, post(t, r, report.caller, string(course.Type), course.Id, body), coursetest.Want{Status: 200})
		ids = append(ids, report.id)
	}

	const start, second = "OPENING dojo-opening m1/0 [] ", "OPENING dojo-opening m1/0 [e2e4 e7e5] "
	want := map[string]int{
		start + "asked":                              3,
		start + "first:e2e4:right":                   1,
		start + "first:h2h4:wrong":                   2,
		start + "retry:a2a3:wrong":                   1,
		start + "retry:d2d4:accepted":                1,
		start + "solved":                             2,
		start + "abandoned":                          1,
		start + "hint:user":                          1,
		start + "hint:auto":                          1,
		start + "solutionShown":                      1,
		second + "asked":                             1,
		second + "first:g1f3:right":                  1,
		second + "solved":                            1,
		"OPENING dojo-opening m1/0 lesson completed": 2,
	}
	if diff := cmp.Diff(want, r.counts); diff != "" {
		t.Errorf("counters mismatch (-want +got):\n%s", diff)
	}
	if diff := cmp.Diff(ids, r.ids); diff != "" {
		t.Errorf("report ids mismatch (-want +got):\n%s", diff)
	}
}

func TestValidation(t *testing.T) {
	const (
		notAReport = "the body must be one lesson report"
		badTurn    = "turn is not valid"
	)
	tenWrong := `"a2a3","a2a4","b2b3","b2b4","c2c3","c2c4","d2d3","d2d4","e2e3","f2f3"`
	turn := func(fields string) string { return reportOf(`"turn":{` + fields + `}`) }

	for name, tc := range map[string]struct {
		body    string
		status  int
		message string
	}{
		"TenWrongMoves": {turn(`"path":"","wrong":[` + tenWrong + `]`), 200, ""},
		"Variation":     {turn(`"path":"d2d4 d7d5","wrong":[]`), 200, ""},

		"Empty":              {"", 400, notAReport},
		"NotJson":            {"turn", 400, notAReport},
		"List":               {"[]", 400, notAReport},
		"TwoReports":         {reportOf(`"completed":true`) + reportOf(`"completed":true`), 400, notAReport},
		"ChosenAmount":       {reportOf(`"completed":true,"count":100`), 400, notAReport},
		"ChosenAmountInTurn": {turn(`"path":"","wrong":[],"delta":100`), 400, notAReport},
		"Username":           {reportOf(`"completed":true,"username":"memberA"`), 400, notAReport},
		"CompletedCount":     {reportOf(`"completed":2`), 400, notAReport},
		"TooLarge":           {strings.Repeat(" ", maxBodyBytes) + reportOf(`"completed":true`), 413, "too large"},

		"Null":              {"null", 400, "id must be a UUID"},
		"NoId":              {`{"item":"m1/0","completed":true}`, 400, "id must be a UUID"},
		"IdIsNotAUuid":      {`{"id":"memberA","item":"m1/0","completed":true}`, 400, "id must be a UUID"},
		"IdWithoutDashes":   {`{"id":"` + strings.ReplaceAll(reportId, "-", "") + `","item":"m1/0","completed":true}`, 400, "id must be a UUID"},
		"NoItem":            {`{"id":"` + reportId + `","completed":true}`, 400, "item is missing"},
		"LongItem":          {`{"id":"` + reportId + `","item":"` + strings.Repeat("a", maxItemBytes+1) + `","completed":true}`, 400, "too long"},
		"NothingToCount":    {`{"id":"` + reportId + `","item":"m1/0"}`, 400, "the report is empty"},
		"NotCompleted":      {reportOf(`"completed":false`), 400, "the report is empty"},
		"SanInPath":         {turn(`"path":"e4 e5","wrong":[]`), 400, badTurn},
		"DoubleSpace":       {turn(`"path":"e2e4  e7e5","wrong":[]`), 400, badTurn},
		"TrailingSpace":     {turn(`"path":"e2e4 e7e5 ","wrong":[]`), 400, badTurn},
		"LongPath":          {turn(`"path":"` + strings.Repeat("e2e4 ", maxPathMoves) + `e2e4","wrong":[]`), 400, badTurn},
		"WrongMoveIsNotUci": {turn(`"path":"","wrong":["a hint"]`), 400, badTurn},
		"AnswerIsNotUci":    {turn(`"path":"","wrong":[],"answer":{"move":"e2e4:right","kind":"right"}`), 400, badTurn},
		"UnknownPromotion":  {turn(`"path":"","wrong":["a7a8k"]`), 400, badTurn},
		"ElevenWrongMoves":  {turn(`"path":"","wrong":[` + tenWrong + `,"f2f4"]`), 400, badTurn},
		"RepeatedWrongMove": {turn(`"path":"","wrong":["h2h4","h2h4"]`), 400, badTurn},
		"AnswerWasWrong":    {turn(`"path":"","wrong":["e2e4"],"answer":{"move":"e2e4","kind":"right"}`), 400, badTurn},
		"UnknownKind":       {turn(`"path":"","wrong":[],"answer":{"move":"e2e4","kind":"wrong"}`), 400, badTurn},
		"NoKind":            {turn(`"path":"","wrong":[],"answer":{"move":"e2e4"}`), 400, badTurn},
		"UnknownHint":       {turn(`"path":"","wrong":[],"hint":"both"`), 400, badTurn},

		"AnotherItem":    {`{"id":"` + reportId + `","item":"m1/1","completed":true}`, 404, "lesson not found"},
		"AnotherLine":    {turn(`"path":"e2e4 c7c5","wrong":[]`), 400, "no such question"},
		"EndOfTheGame":   {turn(`"path":"e2e4 e7e5 g1f3","wrong":[]`), 400, "no such question"},
		"ImpossibleMove": {turn(`"path":"","wrong":["e2e5"]`), 400, "no such question"},
	} {
		t.Run(name, func(t *testing.T) {
			r, course := recorderWith(t, coursetest.LoadCases(t), "dojoCourse")

			resp := post(t, r, "memberA", string(course.Type), course.Id, tc.body)

			coursetest.CheckResponse(t, resp, coursetest.Want{Status: tc.status, MessageIncludes: tc.message})
			if recorded := len(r.ids) > 0; recorded != (tc.status == 200) {
				t.Errorf("status = %d, recorded = %v", tc.status, recorded)
			}
		})
	}
}

func TestMissingPathBeforeCourseLookup(t *testing.T) {
	original := repository
	repository = nil
	t.Cleanup(func() { repository = original })
	for _, path := range []map[string]string{{"type": "MEMBER"}, {"id": "missing"}, {}} {
		req := coursetest.Request("memberA")
		req.PathParameters = path
		req.Body = reportOf(`"completed":true`)
		resp, err := handler(context.Background(), req)
		if err != nil || resp.StatusCode != 400 {
			t.Errorf("path=%v status=%d err=%v", path, resp.StatusCode, err)
		}
	}
}

// TestMemberAccess runs the read cases that the get handler uses. Only the
// anonymous answer differs because this route needs an account.
func TestMemberAccess(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, tc := range cases.Read {
		t.Run(tc.Row, func(t *testing.T) {
			r, course := recorderWith(t, cases, tc.Stored)
			caller, want := "", coursetest.Want{Status: 401, MessageIncludes: "sign in"}
			if tc.Caller != nil {
				caller, want = *tc.Caller, tc.Want
			}

			resp := post(t, r, caller, string(course.Type), course.Id, reportOf(`"completed":true`))

			coursetest.CheckResponse(t, resp, want)
			if recorded := len(r.ids) > 0; recorded != (want.Status == 200) {
				t.Errorf("status = %d, recorded = %v", want.Status, recorded)
			}
		})
	}
}

func TestOtherTypesAccess(t *testing.T) {
	cases := coursetest.LoadCases(t)
	draft := func(c *database.Course) { c.Status = database.CourseStatusDraft }
	sold := func(c *database.Course) { c.IncludedWithSubscription = false }
	soldToAll := func(c *database.Course) { c.IncludedWithSubscription, c.AvailableForFreeUsers = false, true }

	for name, tc := range map[string]struct {
		caller    string
		change    func(*database.Course)
		purchased bool
		status    int
	}{
		"Anonymous":                 {"", nil, false, 401},
		"Subscriber":                {"memberA", nil, false, 200},
		"NoSubscription":            {"free", nil, false, 403},
		"SubscriberWithoutPurchase": {"memberA", sold, false, 403},
		"SubscriberWithPurchase":    {"memberA", sold, true, 200},
		"LapsedWithPurchase":        {"lapsed", sold, true, 403},
		"FreeUserWithPurchase":      {"free", soldToAll, true, 200},
		"FreeUserWithoutPurchase":   {"free", soldToAll, false, 403},
		"SubscriberOnADraft":        {"memberA", draft, false, 404},
		"PurchaserOnADraft":         {"memberA", draft, true, 404},
		"AdminOnADraft":             {"admin", draft, false, 200},
	} {
		t.Run(name, func(t *testing.T) {
			r, course := recorderWith(t, cases, "dojoCourse")
			if tc.change != nil {
				tc.change(&course)
				r.Store(course)
			}
			if tc.purchased {
				user := r.Users[tc.caller]
				user.PurchasedCourses = map[string]bool{course.Id: true}
				r.Users[tc.caller] = user
			}

			resp := post(t, r, tc.caller, string(course.Type), course.Id, reportOf(`"completed":true`))

			coursetest.CheckResponse(t, resp, coursetest.Want{Status: tc.status})
			if recorded := len(r.ids) > 0; recorded != (tc.status == 200) {
				t.Errorf("status = %d, recorded = %v", tc.status, recorded)
			}
		})
	}
}

// Return the same response for hidden and missing courses so callers cannot
// tell whether a private course exists.
func TestHiddenMemberCourseLooksUnknown(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, caller := range []string{"free", "memberB"} {
		for _, item := range []string{"m1/0", "no-such-item"} {
			t.Run(caller+"/"+item, func(t *testing.T) {
				r, course := recorderWith(t, cases, "memberDraftA")
				body := `{"id":"` + reportId + `","item":"` + item + `","completed":true}`

				hidden := post(t, r, caller, "MEMBER", course.Id, body)
				unknown := post(t, r, caller, "MEMBER", "memberA.no-such-course", body)

				coursetest.CheckResponse(t, hidden, coursetest.Want{Status: 404})
				if hidden.StatusCode != unknown.StatusCode || hidden.Body != unknown.Body {
					t.Errorf("hidden = %d %s, unknown = %d %s; want identical answers", hidden.StatusCode, hidden.Body, unknown.StatusCode, unknown.Body)
				}
			})
		}
	}
}

func TestLogsLeaveOutTheReaderAndTheMoves(t *testing.T) {
	var logs bytes.Buffer
	stdlog.SetOutput(&logs)
	t.Cleanup(func() { stdlog.SetOutput(os.Stderr) })
	log.SetLevel(log.DebugLevel)

	r, course := recorderWith(t, coursetest.LoadCases(t), "dojoCourse")
	for _, body := range []string{
		reportOf(`"turn":{"path":"","wrong":["h2h4"]}`),
		reportOf(`"turn":{"path":"","wrong":["h2h4"],"hint":"both"}`),
		reportOf(`"turn":{"path":"e2e4","wrong":["h2h4"]}`),
		reportOf(`"turn":{"path":"","wrong":["h2h4"],"delta":1}`),
	} {
		post(t, r, "memberA", string(course.Type), course.Id, body)
	}

	if logs.Len() == 0 {
		t.Fatal("the handler logged nothing")
	}
	for _, private := range []string{"memberA", "h2h4", reportId} {
		if strings.Contains(logs.String(), private) {
			t.Errorf("the logs contain %q:\n%s", private, logs.String())
		}
	}
}
