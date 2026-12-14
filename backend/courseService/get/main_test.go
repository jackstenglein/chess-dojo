package main

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/api"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/courseService/coursetest"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

func get(t *testing.T, r *coursetest.Repository, username, courseType, id string) api.Response {
	t.Helper()
	original := repository
	repository = r
	t.Cleanup(func() { repository = original })

	req := coursetest.Request(username)
	req.PathParameters = map[string]string{"type": courseType, "id": id}
	if username == "" {
		req.RawPath = "/public/courses/" + courseType + "/" + id
	} else {
		req.RawPath = "/courses/" + courseType + "/" + id
	}
	resp, err := handler(context.Background(), req)
	if err != nil {
		t.Fatal(err)
	}
	return resp
}

// TestMemberRead runs the read cases in testdata/access_cases.json.
func TestMemberRead(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, tc := range cases.Read {
		t.Run(tc.Row, func(t *testing.T) {
			course := cases.Course(t, tc.Stored)
			caller := ""
			if tc.Caller != nil {
				caller = cases.Users[*tc.Caller].Username
			}

			resp := get(t, cases.Repository(t, tc.Stored), caller, string(course.Type), course.Id)

			coursetest.CheckResponse(t, resp, tc.Want)
			if tc.Want.Status != 200 {
				return
			}
			var body GetCourseResponse
			if err := json.Unmarshal([]byte(resp.Body), &body); err != nil {
				t.Fatal(err)
			}
			if tc.Want.IsBlocked != nil && body.IsBlocked != *tc.Want.IsBlocked {
				t.Errorf("isBlocked = %v, want %v", body.IsBlocked, *tc.Want.IsBlocked)
			}
			if len(body.Course.Chapters) != len(course.Chapters) {
				t.Errorf("chapters = %d, want %d", len(body.Course.Chapters), len(course.Chapters))
			}
		})
	}
}

func TestOtherTypesAreReadAsToday(t *testing.T) {
	cases := coursetest.LoadCases(t)

	t.Run("AnonymousWithoutCheckoutIsBlocked", func(t *testing.T) {
		resp := get(t, cases.Repository(t, "dojoCourse"), "", "OPENING", "dojo-opening")

		var body GetCourseResponse
		if err := json.Unmarshal([]byte(resp.Body), &body); err != nil {
			t.Fatal(err)
		}
		if resp.StatusCode != 200 || !body.IsBlocked {
			t.Errorf("status = %d, isBlocked = %v, want 200 and blocked", resp.StatusCode, body.IsBlocked)
		}
	})

	t.Run("CoachDoesNotReadOwnDraft", func(t *testing.T) {
		resp := get(t, cases.Repository(t, "coachCourse"), "coach", "OPENING", "coach-opening")

		coursetest.CheckResponse(t, resp, coursetest.Want{Status: 404})
	})
}

// Return the same response for hidden and missing courses so callers cannot
// tell whether a private course exists.
func TestHiddenMemberCourseLooksUnknown(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, caller := range []string{"", "free", "memberB"} {
		t.Run("caller="+caller, func(t *testing.T) {
			hidden := get(t, cases.Repository(t, "memberDraftA"), caller, "MEMBER", "memberA.draft-0001")
			unknown := get(t, cases.Repository(t, "memberDraftA"), caller, "MEMBER", "memberA.no-such-course")

			coursetest.CheckResponse(t, hidden, coursetest.Want{Status: 404})
			if hidden.StatusCode != unknown.StatusCode || hidden.Body != unknown.Body {
				t.Errorf("hidden = %d %s, unknown = %d %s; want identical answers", hidden.StatusCode, hidden.Body, unknown.StatusCode, unknown.Body)
			}
		})
	}
}

func TestGetAfterAcknowledgedCreate(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, timing := range []string{"lagging", "replicated"} {
		for _, caller := range []string{"memberA", "memberB"} {
			t.Run(timing+"/"+caller, func(t *testing.T) {
				r := cases.Repository(t)
				r.Lagging = timing == "lagging"
				course := cases.Course(t, "memberDraftA")
				course.Revision = database.CourseRevision("", &course)
				if err := r.SetCourse(&course, ""); err != nil {
					t.Fatal(err)
				}

				resp := get(t, r, caller, "MEMBER", course.Id)

				want := 200
				if caller != course.Owner {
					want = 404
				}
				coursetest.CheckResponse(t, resp, coursetest.Want{Status: want})
				if want == 200 {
					var body GetCourseResponse
					if err := json.Unmarshal([]byte(resp.Body), &body); err != nil || body.Course == nil || body.Course.Revision != course.Revision {
						t.Fatalf("read after create = %s, want revision %s", resp.Body, course.Revision)
					}
				}
			})
		}
	}
}

func TestMissingPathBeforeCourseLookup(t *testing.T) {
	original := repository
	repository = nil
	t.Cleanup(func() { repository = original })
	for _, path := range []map[string]string{{"type": "MEMBER"}, {"id": "missing"}, {}} {
		for _, caller := range []string{"", "memberA"} {
			req := coursetest.Request(caller)
			req.PathParameters = path
			resp, err := handler(context.Background(), req)
			if err != nil || resp.StatusCode != 400 {
				t.Errorf("path=%v caller=%q status=%d err=%v", path, caller, resp.StatusCode, err)
			}
		}
	}
}
