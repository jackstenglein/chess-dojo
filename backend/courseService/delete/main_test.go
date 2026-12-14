package main

import (
	"context"
	"testing"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/api"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/courseService/coursetest"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

// TestDelete runs the delete cases in testdata/access_cases.json.
func TestDelete(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, tc := range cases.Delete {
		t.Run(tc.Row, func(t *testing.T) {
			r := cases.Repository(t)
			if tc.Stored != nil {
				r.Store(cases.Course(t, *tc.Stored))
			}
			original := repository
			repository = r
			t.Cleanup(func() { repository = original })

			caller := ""
			if tc.Caller != nil {
				caller = cases.Users[*tc.Caller].Username
			}
			req := coursetest.Request(caller)
			req.PathParameters = map[string]string{"type": tc.Type, "id": tc.Id}

			resp, err := handler(context.Background(), req)
			if err != nil {
				t.Fatal(err)
			}

			coursetest.CheckResponse(t, resp, tc.Want)
			_, exists := r.Stored(tc.Type, tc.Id)
			if tc.Want.Status == 200 && exists {
				t.Errorf("course %s/%s is still stored", tc.Type, tc.Id)
			}
			if tc.Want.Status != 200 && r.Deletes != 0 {
				t.Errorf("a refused delete removed a course")
			}
		})
	}
}

func TestDeleteWithoutUsername(t *testing.T) {
	cases := coursetest.LoadCases(t)
	original := repository
	repository = cases.Repository(t, "memberDraftA")
	t.Cleanup(func() { repository = original })
	req := coursetest.Request("")
	req.PathParameters = map[string]string{"type": "MEMBER", "id": "memberA.draft-0001"}

	resp, err := handler(context.Background(), req)
	if err != nil {
		t.Fatal(err)
	}

	coursetest.CheckResponse(t, resp, coursetest.Want{Status: 403})
}

func deleteAs(t *testing.T, r *coursetest.Repository, caller, courseType, id string) api.Response {
	t.Helper()
	original := repository
	repository = r
	t.Cleanup(func() { repository = original })
	req := coursetest.Request(caller)
	req.PathParameters = map[string]string{"type": courseType, "id": id}
	resp, err := handler(context.Background(), req)
	if err != nil {
		t.Fatal(err)
	}
	return resp
}

func TestSomeoneElsesCourseLooksUnknown(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, caller := range []string{"memberB", "free", "lapsed"} {
		t.Run(caller, func(t *testing.T) {
			r := cases.Repository(t, "memberDraftA")
			hidden := deleteAs(t, r, caller, "MEMBER", "memberA.draft-0001")
			unknown := deleteAs(t, r, caller, "MEMBER", "memberA.no-such-course")

			coursetest.CheckResponse(t, hidden, coursetest.Want{Status: 404})
			if hidden.StatusCode != unknown.StatusCode || hidden.Body != unknown.Body {
				t.Errorf("someone else's = %d %s, unknown = %d %s; want identical answers", hidden.StatusCode, hidden.Body, unknown.StatusCode, unknown.Body)
			}
			if _, ok := r.Stored("MEMBER", "memberA.draft-0001"); !ok {
				t.Errorf("someone else's course was deleted")
			}
		})
	}
}

// Check ownership on delete in case the owner changed after the read.
func TestDeleteKeepsTheOwnerCondition(t *testing.T) {
	cases := coursetest.LoadCases(t)
	r := cases.Repository(t, "memberDraftA")
	r.BeforeDelete = func(r *coursetest.Repository) {
		taken := cases.Course(t, "memberDraftA")
		taken.Owner = "memberB"
		r.Store(taken)
	}

	resp := deleteAs(t, r, "memberA", "MEMBER", "memberA.draft-0001")

	coursetest.CheckResponse(t, resp, coursetest.Want{Status: 404})
	if stored, ok := r.Stored("MEMBER", "memberA.draft-0001"); !ok || stored.Owner != "memberB" {
		t.Errorf("stored = %+v, %v; want memberB's course in place", stored, ok)
	}
}

func TestDeleteAfterAcknowledgedCreate(t *testing.T) {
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

				resp := deleteAs(t, r, caller, "MEMBER", course.Id)

				want := 200
				if caller != course.Owner {
					want = 404
				}
				coursetest.CheckResponse(t, resp, coursetest.Want{Status: want})
				_, exists := r.Stored("MEMBER", course.Id)
				if exists != (want == 404) || (r.Deletes == 1) != (want == 200) {
					t.Fatalf("course exists = %t, deletes = %d", exists, r.Deletes)
				}
			})
		}
	}
}

func TestDeleteRemovesTheCoverStoredAtDeletion(t *testing.T) {
	cases := coursetest.LoadCases(t)
	r := cases.Repository(t, "memberDraftA")
	course := cases.Course(t, "memberDraftA")
	key := database.NewCourseCoverKey(&course, "png")
	r.BeforeDelete = func(r *coursetest.Repository) { course.CoverURL = database.CourseCoverURL(key); r.Store(course) }
	var deleted string
	previous := deleteImage
	deleteImage = func(key string) error { deleted = key; return nil }
	t.Cleanup(func() { deleteImage = previous })
	resp := deleteAs(t, r, "memberA", "MEMBER", course.Id)
	if resp.StatusCode != 200 || deleted != key {
		t.Fatalf("delete status %d, deleted %q", resp.StatusCode, deleted)
	}
}
