package main

import (
	"context"
	"encoding/json"
	"fmt"
	"reflect"
	"testing"

	"github.com/google/go-cmp/cmp"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/courseService/coursetest"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

func useRepository(t *testing.T, r *coursetest.Repository) {
	t.Setenv("memberCourses", "subscribers")
	original := repository
	repository = r
	t.Cleanup(func() { repository = original })
}

func put(t *testing.T, username, body string) api.Response {
	t.Helper()
	req := coursetest.Request(username)
	req.Body = body
	resp, err := handler(context.Background(), req)
	if err != nil {
		t.Fatal(err)
	}
	return resp
}

func decodeCourse(t *testing.T, body string) database.Course {
	t.Helper()
	var c database.Course
	if err := json.Unmarshal([]byte(body), &c); err != nil {
		t.Fatalf("body %q: %v", body, err)
	}
	return c
}

func mustJSON(t *testing.T, v any) string {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

// TestWriteAuthorization runs the write cases in testdata/access_cases.json.
func TestWriteAuthorization(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, tc := range cases.Write {
		t.Run(tc.Row, func(t *testing.T) {
			r := cases.Repository(t)
			body := cases.Course(t, tc.Body)
			var stored database.Course
			if tc.Stored != nil {
				stored = cases.Course(t, *tc.Stored)
				r.Store(stored)
			}
			caller := ""
			if tc.Caller != nil {
				caller = cases.Users[*tc.Caller].Username
			}
			for i := range tc.OwnedMemberCourses {
				r.Store(database.Course{Type: database.Member, Id: fmt.Sprintf("owned-%d", i), Owner: caller, Name: "Owned"})
			}
			useRepository(t, r)

			resp := put(t, caller, cases.Body(t, tc.Body, tc.Patch))

			coursetest.CheckResponse(t, resp, tc.Want)
			id := body.Id
			if v, ok := tc.Patch["id"].(string); ok {
				id = v
			}
			got, exists := r.Stored(string(body.Type), id)
			if tc.Want.Status != 200 {
				if r.Puts != 0 {
					t.Errorf("a refused write stored the course: %+v", got)
				}
				return
			}
			if !exists {
				t.Fatalf("course %s/%s was not stored", body.Type, id)
			}
			coursetest.CheckCourse(t, got, tc.Want.Course)
			coursetest.CheckCourse(t, decodeCourse(t, resp.Body), tc.Want.Course)
		})
	}
}

func TestMemberCoursesClosed(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, tc := range []struct {
		name, setting, caller string
		stored                bool
		patch                 map[string]any
		status                int
	}{
		{"default create", "", "memberA", false, map[string]any{"id": ""}, 403},
		{"subscriber save", "admins", "memberA", true, nil, 403},
		{"invalid setting", "Subscribers", "memberA", false, nil, 403},
		{"missing revision target", "admins", "memberA", false, map[string]any{"revision": "old"}, 403},
		{"admin create", "admins", "admin", false, nil, 200},
		{"admin save", "admins", "admin", true, nil, 200},
	} {
		t.Run(tc.name, func(t *testing.T) {
			r := cases.Repository(t)
			if tc.stored {
				r.Store(cases.Course(t, "memberDraftAOldName"))
			}
			useRepository(t, r)
			t.Setenv("memberCourses", tc.setting)
			resp := put(t, tc.caller, cases.Body(t, "memberDraftA", tc.patch))
			coursetest.CheckResponse(t, resp, coursetest.Want{Status: tc.status, MessageIncludes: "admins"})
			if tc.status == 403 && r.Puts != 0 {
				t.Fatal("a refused write stored the course")
			}
		})
	}
}

func TestOfferedModes(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for name, caller := range map[string]string{"dojoCourse": "admin", "memberDraftA": "memberA"} {
		for _, tc := range []struct {
			modes  []string
			status int
		}{
			{[]string{}, 200},
			{[]string{"solve"}, 200},
			{[]string{"book"}, 200},
			{[]string{"memorize"}, 200},
			{[]string{"lesson"}, 200},
			{[]string{"read", "solve", "book"}, 200},
			{[]string{"read", "solve", "memorize", "lesson", "book"}, 200},
			{[]string{"book", "book"}, 400},
			{[]string{"lesson", "lesson"}, 400},
			{[]string{"watch"}, 400},
			{[]string{"read", "read"}, 400},
		} {
			t.Run(name+mustJSON(t, tc.modes), func(t *testing.T) {
				r := cases.Repository(t, name)
				useRepository(t, r)
				resp := put(t, caller, cases.Body(t, name, map[string]any{"offeredModes": tc.modes}))
				coursetest.CheckResponse(t, resp, coursetest.Want{Status: tc.status, MessageIncludes: "offeredModes"})
				if tc.status == 200 {
					got := decodeCourse(t, resp.Body)
					if diff := cmp.Diff(tc.modes, got.OfferedModes); diff != "" {
						t.Errorf("offeredModes mismatch (-want +got):\n%s", diff)
					}
				}
			})
		}
	}
}

func TestOtherTypesAreValidatedAsToday(t *testing.T) {
	cases := coursetest.LoadCases(t)
	r := cases.Repository(t, "coachCourse")
	useRepository(t, r)

	resp := put(t, "coach", cases.Body(t, "coachCourse", map[string]any{"description": ""}))

	coursetest.CheckResponse(t, resp, coursetest.Want{Status: 400, MessageIncludes: "description"})
}

func TestRevision(t *testing.T) {
	cases := coursetest.LoadCases(t)

	t.Run("SavedCourseCarriesTheRevisionOfItsContent", func(t *testing.T) {
		r := cases.Repository(t, "memberDraftA")
		useRepository(t, r)

		madeUp := put(t, "memberA", cases.Body(t, "memberDraftA", map[string]any{"revision": "made-up", "name": "Made up"}))
		coursetest.CheckResponse(t, madeUp, coursetest.Want{Status: 409})

		resp := put(t, "memberA", cases.Body(t, "memberDraftA", nil))

		if resp.StatusCode != 200 {
			t.Fatalf("status = %d; body = %s", resp.StatusCode, resp.Body)
		}
		stored, _ := r.Stored("MEMBER", "memberA.draft-0001")
		if want := database.CourseRevision("", &stored); stored.Revision == "" || stored.Revision != want {
			t.Errorf("stored revision = %q, want the revision %q of a save on an empty base", stored.Revision, want)
		}
		if got := decodeCourse(t, resp.Body).Revision; got != stored.Revision {
			t.Errorf("response revision = %q, want %q", got, stored.Revision)
		}
	})

	t.Run("RepeatedIdenticalPutIsAccepted", func(t *testing.T) {
		r := cases.Repository(t, "memberDraftA")
		useRepository(t, r)
		first := put(t, "memberA", cases.Body(t, "memberDraftA", nil))
		base := decodeCourse(t, first.Body).Revision
		body := cases.Body(t, "memberDraftA", map[string]any{"revision": base, "name": "Renamed"})

		saved := put(t, "memberA", body)
		repeated := put(t, "memberA", body)

		if saved.StatusCode != 200 || repeated.StatusCode != 200 {
			t.Fatalf("statuses = %d, %d; bodies = %s, %s", saved.StatusCode, repeated.StatusCode, saved.Body, repeated.Body)
		}
		if a, b := decodeCourse(t, saved.Body).Revision, decodeCourse(t, repeated.Body).Revision; a != b {
			t.Errorf("revisions = %q, %q, want equal", a, b)
		}
	})

	t.Run("SameContentOnADifferentBaseGetsADifferentRevision", func(t *testing.T) {
		r := cases.Repository(t, "memberDraftA")
		useRepository(t, r)
		first := decodeCourse(t, put(t, "memberA", cases.Body(t, "memberDraftA", nil)).Body)
		again := first
		again.Revision = first.Revision
		second := put(t, "memberA", mustJSON(t, again))
		if second.StatusCode != 200 {
			t.Fatalf("status = %d; body = %s", second.StatusCode, second.Body)
		}

		if got := decodeCourse(t, second.Body).Revision; got == first.Revision {
			t.Errorf("revision after an identical save on base %q = %q, want a different one", first.Revision, got)
		}
	})

	t.Run("ReplayOfAnOldRequestIsRefusedAfterTheContentReturned", func(t *testing.T) {
		r := cases.Repository(t)
		useRepository(t, r)
		const id = "memberA.replay-test"
		a := cases.Course(t, "memberDraftA")
		a.Id = id
		b := a
		b.Name = "B"

		firstRequest := mustJSON(t, a)
		saveA := decodeCourse(t, put(t, "memberA", firstRequest).Body)
		b.Revision = saveA.Revision
		saveB := put(t, "memberA", mustJSON(t, b))
		a.Revision = decodeCourse(t, saveB.Body).Revision
		saveAAgain := put(t, "memberA", mustJSON(t, a))
		if saveB.StatusCode != 200 || saveAAgain.StatusCode != 200 {
			t.Fatalf("statuses = %d, %d; bodies = %s, %s", saveB.StatusCode, saveAAgain.StatusCode, saveB.Body, saveAAgain.Body)
		}
		before, _ := r.Stored("MEMBER", id)

		replay := put(t, "memberA", firstRequest)

		coursetest.CheckResponse(t, replay, coursetest.Want{Status: 409})
		if after, _ := r.Stored("MEMBER", id); !reflect.DeepEqual(after, before) {
			t.Errorf("the replay changed the stored course:\n%s", cmp.Diff(before, after))
		}
	})

	t.Run("CourseStoredBeforeRevisionsCanBeSavedWithoutOne", func(t *testing.T) {
		r := cases.Repository(t, "memberDraftA")
		useRepository(t, r)
		if stored, _ := r.Stored("MEMBER", "memberA.draft-0001"); stored.Revision != "" {
			t.Fatalf("fixture has revision %q", stored.Revision)
		}

		resp := put(t, "memberA", cases.Body(t, "memberDraftA", map[string]any{"name": "Renamed"}))

		coursetest.CheckResponse(t, resp, coursetest.Want{Status: 200})
	})

	t.Run("StaleBaseIsRefusedWithTheStoredCourse", func(t *testing.T) {
		r := cases.Repository(t, "memberDraftA")
		useRepository(t, r)
		loaded := decodeCourse(t, put(t, "memberA", cases.Body(t, "memberDraftA", nil)).Body)

		other := loaded
		other.Name = "Saved by the other editor"
		if resp := put(t, "memberA", mustJSON(t, other)); resp.StatusCode != 200 {
			t.Fatalf("first save: status = %d; body = %s", resp.StatusCode, resp.Body)
		}
		winner, _ := r.Stored("MEMBER", "memberA.draft-0001")

		mine := loaded
		mine.Name = "Saved by me"
		resp := put(t, "memberA", mustJSON(t, mine))

		if resp.StatusCode != 409 {
			t.Fatalf("status = %d, want 409; body = %s", resp.StatusCode, resp.Body)
		}
		var body struct {
			Code    int             `json:"code"`
			Message string          `json:"message"`
			Course  database.Course `json:"course"`
		}
		if err := json.Unmarshal([]byte(resp.Body), &body); err != nil {
			t.Fatal(err)
		}
		if body.Code != 409 || body.Message == "" {
			t.Errorf("body = %s, want code 409 and a message", resp.Body)
		}
		if body.Course.Name != winner.Name || body.Course.Revision != winner.Revision {
			t.Errorf("409 course = %q at %q, want %q at %q", body.Course.Name, body.Course.Revision, winner.Name, winner.Revision)
		}
		if stored, _ := r.Stored("MEMBER", "memberA.draft-0001"); stored.Name != winner.Name {
			t.Errorf("stored name = %q, want %q", stored.Name, winner.Name)
		}
	})

	t.Run("AdminFormSavesTwiceAndAStaleFormSaveConflicts", func(t *testing.T) {
		r := cases.Repository(t, "dojoCourse")
		useRepository(t, r)
		form := cases.Course(t, "dojoCourse")

		form.Description = "First save"
		first := put(t, "admin", mustJSON(t, form))
		if first.StatusCode != 200 {
			t.Fatalf("first save: status = %d; body = %s", first.StatusCode, first.Body)
		}
		form = decodeCourse(t, first.Body)
		form.Description = "Second save"
		second := put(t, "admin", mustJSON(t, form))
		if second.StatusCode != 200 {
			t.Fatalf("second save: status = %d; body = %s", second.StatusCode, second.Body)
		}

		form.Description = "Saved from a stale form"
		stale := put(t, "admin", mustJSON(t, form))
		coursetest.CheckResponse(t, stale, coursetest.Want{Status: 409})
		if stored, _ := r.Stored("OPENING", "dojo-opening"); stored.Description != "Second save" {
			t.Errorf("stored description = %q, want Second save", stored.Description)
		}
	})

	t.Run("ConflictAfterTheOwnerChangedIsRefused", func(t *testing.T) {
		r := cases.Repository(t, "memberDraftA")
		r.BeforePut = func(r *coursetest.Repository) {
			taken := cases.Course(t, "memberDraftA")
			taken.Owner = "memberB"
			taken.Revision = "changed-by-admin"
			r.Store(taken)
			r.BeforePut = nil
		}
		useRepository(t, r)

		resp := put(t, "memberA", cases.Body(t, "memberDraftA", nil))

		coursetest.CheckResponse(t, resp, coursetest.Want{Status: 403})
	})
}

func TestItemTooLarge(t *testing.T) {
	cases := coursetest.LoadCases(t)
	r := cases.Repository(t, "memberDraftA")
	r.PutErr = errors.New(413, "Invalid request: the course is larger than the 400 KB a course can hold", "")
	useRepository(t, r)

	resp := put(t, "memberA", cases.Body(t, "memberDraftA", nil))

	coursetest.CheckResponse(t, resp, coursetest.Want{Status: 413})
}
