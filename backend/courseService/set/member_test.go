package main

import (
	"encoding/json"
	"fmt"
	"reflect"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/google/go-cmp/cmp"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/courseService/coursetest"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

func module0(c *database.Course) *database.CourseModule { return c.Chapters[0].Modules[0] }

// clearedFields lists the course, chapter and module fields that a MEMBER save
// resets and the value to expect for each.
var clearedFields = []struct {
	field string
	set   func(c *database.Course)
	get   func(c database.Course) any
	want  any // nil means the zero value
}{
	{"description", func(c *database.Course) { c.Description = "x" }, func(c database.Course) any { return c.Description }, nil},
	{"whatsIncluded", func(c *database.Course) { c.WhatsIncluded = []string{"x"} }, func(c database.Course) any { return c.WhatsIncluded }, nil},
	{"cohorts", func(c *database.Course) { c.Cohorts = []database.DojoCohort{"1500-1600"} }, func(c database.Course) any { return c.Cohorts }, nil},
	{"cohortRange", func(c *database.Course) { c.CohortRange = "1500-1600" }, func(c database.Course) any { return c.CohortRange }, nil},
	{"coverUrl", func(c *database.Course) { c.CoverURL = "https://other.example/cover.png" }, func(c database.Course) any { return c.CoverURL }, nil},
	{"imageUrl", func(c *database.Course) { c.ImageUrl = "https://tracker.example/pixel.gif" }, func(c database.Course) any { return c.ImageUrl }, nil},
	{"videoUrl", func(c *database.Course) { c.VideoUrl = "https://evil.example/intro" }, func(c database.Course) any { return c.VideoUrl }, nil},
	{"stripeId", func(c *database.Course) { c.StripeId = "acct_spoofed" }, func(c database.Course) any { return c.StripeId }, nil},
	{"purchaseOptions", func(c *database.Course) {
		c.PurchaseOptions = []database.CoursePurchaseOption{{Name: "Course", FullPrice: 2000}}
	}, func(c database.Course) any { return c.PurchaseOptions }, nil},
	{"includedWithSubscription", func(c *database.Course) { c.IncludedWithSubscription = true }, func(c database.Course) any { return c.IncludedWithSubscription }, nil},
	{"availableForFreeUsers", func(c *database.Course) { c.AvailableForFreeUsers = true }, func(c database.Course) any { return c.AvailableForFreeUsers }, nil},
	{"hideChapterIndices", func(c *database.Course) { c.HideChapterIndices = true }, func(c database.Course) any { return c.HideChapterIndices }, nil},
	{"hideModuleIndices", func(c *database.Course) { c.HideModuleIndices = true }, func(c database.Course) any { return c.HideModuleIndices }, nil},
	{"color", func(c *database.Course) { c.Color = database.CourseColor_White }, func(c database.Course) any { return c.Color }, database.CourseColor_None},
	{"chapters[0].thumbnailFen", func(c *database.Course) { c.Chapters[0].ThumbnailFen = "8/8/8/8/8/8/8/8 w - - 0 1" }, func(c database.Course) any { return c.Chapters[0].ThumbnailFen }, nil},
	{"chapters[0].thumbnailOrientation", func(c *database.Course) { c.Chapters[0].ThumbnailOrientation = "black" }, func(c database.Course) any { return c.Chapters[0].ThumbnailOrientation }, nil},
	{"chapters[0].modules[0].type", func(c *database.Course) { module0(c).Type = database.Video }, func(c database.Course) any { return module0(&c).Type }, database.PgnViewer},
	{"chapters[0].modules[0].description", func(c *database.Course) { module0(c).Description = "x" }, func(c database.Course) any { return module0(&c).Description }, nil},
	{"chapters[0].modules[0].postscript", func(c *database.Course) { module0(c).Postscript = "x" }, func(c database.Course) any { return module0(&c).Postscript }, nil},
	{"chapters[0].modules[0].videoUrls", func(c *database.Course) { module0(c).VideoUrls = []string{"https://evil.example/fake-login"} }, func(c database.Course) any { return module0(&c).VideoUrls }, nil},
	{"chapters[0].modules[0].coach", func(c *database.Course) { module0(c).Coach = database.Jesse }, func(c database.Course) any { return module0(&c).Coach }, nil},
	{"chapters[0].modules[0].positions", func(c *database.Course) {
		module0(c).Positions = []*database.Position{{Fen: "8/8/8/8/8/8/8/8 w - - 0 1"}}
	}, func(c database.Course) any { return module0(&c).Positions }, nil},
}

// memberWrites lists the ways to save a MEMBER course. Each function applies
// the edit, saves the course and returns the stored copy.
var memberWrites = []struct {
	name string
	save func(t *testing.T, cases *coursetest.Cases, edit func(c *database.Course)) database.Course
}{
	{"Create", func(t *testing.T, cases *coursetest.Cases, edit func(c *database.Course)) database.Course {
		r := cases.Repository(t)
		useRepository(t, r)
		body := cases.Course(t, "memberDraftA")
		body.Id = "memberB.shape-test-1"
		edit(&body)
		return mustSave(t, r, "memberB", body)
	}},
	{"UpdateWithRevision", func(t *testing.T, cases *coursetest.Cases, edit func(c *database.Course)) database.Course {
		r := cases.Repository(t, "memberDraftA")
		useRepository(t, r)
		body := decodeCourse(t, put(t, "memberA", cases.Body(t, "memberDraftA", nil)).Body)
		if body.Revision == "" {
			t.Fatal("the first save returned no revision")
		}
		edit(&body)
		return mustSave(t, r, "memberA", body)
	}},
	{"Admin", func(t *testing.T, cases *coursetest.Cases, edit func(c *database.Course)) database.Course {
		r := cases.Repository(t, "memberDraftA")
		useRepository(t, r)
		body := cases.Course(t, "memberDraftA")
		edit(&body)
		return mustSave(t, r, "admin", body)
	}},
}

func mustSave(t *testing.T, r *coursetest.Repository, caller string, body database.Course) database.Course {
	t.Helper()
	resp := put(t, caller, mustJSON(t, body))
	if resp.StatusCode != 200 {
		t.Fatalf("status = %d; body = %s", resp.StatusCode, resp.Body)
	}
	stored, ok := r.Stored(string(body.Type), body.Id)
	if !ok {
		t.Fatalf("course %s/%s was not stored", body.Type, body.Id)
	}
	if returned := decodeCourse(t, resp.Body); !reflect.DeepEqual(returned, stored) {
		t.Errorf("response differs from the stored course:\n%s", cmp.Diff(stored, returned))
	}
	return stored
}

func TestMemberCourseClearedFields(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, write := range memberWrites {
		for _, f := range clearedFields {
			t.Run(write.name+"/"+f.field, func(t *testing.T) {
				stored := write.save(t, cases, f.set)

				got := f.get(stored)
				if f.want == nil {
					if !reflect.ValueOf(got).IsZero() {
						t.Errorf("%s = %#v, want it cleared", f.field, got)
					}
				} else if got != f.want {
					t.Errorf("%s = %#v, want %#v", f.field, got, f.want)
				}
			})
		}

		t.Run(write.name+"/OnlyTheMemberShapeIsStored", func(t *testing.T) {
			stored := write.save(t, cases, func(c *database.Course) {
				for _, f := range clearedFields {
					f.set(c)
				}
			})
			checkOnlyKeys(t, "course", stored, []string{
				"type", "id", "owner", "ownerDisplayName", "name", "color", "status",
				"allowExport", "revision", "defaultMode", "offeredModes", "kind", "chapters",
			})
			for _, chapter := range stored.Chapters {
				checkOnlyKeys(t, "chapter", chapter, []string{"name", "modules"})
				for _, m := range chapter.Modules {
					checkOnlyKeys(t, "module", m, []string{"id", "name", "type", "pgns", "boardOrientation"})
				}
			}
		})
	}
}

// checkOnlyKeys catches unexpected nonzero fields even if the structs gain new
// fields. The caller checks chapters and modules separately.
func checkOnlyKeys(t *testing.T, what string, v any, allowed []string) {
	t.Helper()
	var fields map[string]any
	if err := json.Unmarshal([]byte(mustJSON(t, v)), &fields); err != nil {
		t.Fatal(err)
	}
	for name, value := range fields {
		if name == "chapters" || name == "modules" || slices.Contains(allowed, name) {
			continue
		}
		if value != nil && !reflect.ValueOf(value).IsZero() {
			t.Errorf("%s.%s = %v, want it cleared", what, name, value)
		}
	}
}

func TestPublishedMemberCourseStoresNoVideoUrls(t *testing.T) {
	cases := coursetest.LoadCases(t)
	r := cases.Repository(t)
	useRepository(t, r)
	body := cases.Course(t, "memberPublishedA")
	body.Id = "memberA.video-course"
	body.Chapters[0].Modules[0].Type = database.Video
	body.Chapters[0].Modules[0].VideoUrls = []string{"https://evil.example/fake-login"}

	stored := mustSave(t, r, "memberA", body)

	if stored.Status != database.CourseStatusPublished {
		t.Fatalf("status = %q, want PUBLISHED", stored.Status)
	}
	for _, chapter := range stored.Chapters {
		for _, m := range chapter.Modules {
			if len(m.VideoUrls) != 0 || m.Type != database.PgnViewer {
				t.Errorf("module %s stored as %s with videoUrls %v", m.Id, m.Type, m.VideoUrls)
			}
		}
	}
}

func TestNormalMemberCourseIsStoredUnchanged(t *testing.T) {
	cases := coursetest.LoadCases(t)
	r := cases.Repository(t, "memberDraftA")
	useRepository(t, r)
	normal := database.Course{
		Type:             database.Member,
		Id:               "memberA.draft-0001",
		Owner:            "memberA",
		OwnerDisplayName: "Member A",
		Name:             "A's draft",
		Color:            database.CourseColor_None,
		Status:           database.CourseStatusPublished,
		AllowExport:      true,
		DefaultMode:      "lesson",
		Kind:             "games",
		ItemsKeyed:       true,
		Chapters: []*database.Chapter{
			{Name: "One", Modules: []*database.CourseModule{
				{Id: "a1", Name: "One", Type: database.PgnViewer, Pgns: []string{"1. e4 e5 *", "1. d4 *"}, BoardOrientation: "white"},
				{Id: "a2", Type: database.PgnViewer, BoardOrientation: "black"},
			}},
			{Name: "", Modules: []*database.CourseModule{{Id: "b1", Type: database.PgnViewer}}},
		},
	}

	stored := mustSave(t, r, "memberA", normal)

	stored.Revision = ""
	if diff := cmp.Diff(normal, stored); diff != "" {
		t.Errorf("a normal body changed on save (-sent +stored):\n%s", diff)
	}
}

func TestMemberCourseLimits(t *testing.T) {
	long := strings.Repeat("ö", 101)
	longest := strings.Repeat("ö", 100)
	table := []struct {
		name   string
		edit   func(c *database.Course)
		status int
		field  string
	}{
		{"EmptyName", func(c *database.Course) { c.Name = "" }, 400, "name"},
		{"Name101", func(c *database.Course) { c.Name = long }, 400, "name"},
		{"Name100", func(c *database.Course) { c.Name = longest }, 200, ""},
		{"UnknownStatus", func(c *database.Course) { c.Status = "ARCHIVED" }, 400, "status"},
		{"EmptyStatus", func(c *database.Course) { c.Status = "" }, 200, ""},
		{"UnknownKind", func(c *database.Course) { c.Kind = "puzzles" }, 400, "kind"},
		{"KindGames", func(c *database.Course) { c.Kind = "games" }, 200, ""},
		{"KindOpening", func(c *database.Course) { c.Kind = "opening" }, 200, ""},
		{"KindTactics", func(c *database.Course) { c.Kind = "tactics" }, 200, ""},
		{"KindLesson", func(c *database.Course) { c.Kind = "lesson" }, 200, ""},
		{"UnknownDefaultMode", func(c *database.Course) { c.DefaultMode = "watch" }, 400, "defaultMode"},
		{"DefaultModeRead", func(c *database.Course) { c.DefaultMode = "read" }, 200, ""},
		{"DefaultModeSolve", func(c *database.Course) { c.DefaultMode = "solve" }, 200, ""},
		{"DefaultModeMemorize", func(c *database.Course) { c.DefaultMode = "memorize" }, 200, ""},
		{"DefaultModeLesson", func(c *database.Course) { c.DefaultMode = "lesson" }, 200, ""},
		{"DefaultModeBook", func(c *database.Course) { c.DefaultMode = "book" }, 200, ""},
		{"NullChapter", func(c *database.Course) { c.Chapters = append(c.Chapters, nil) }, 400, "chapters[1]"},
		{"ChapterName101", func(c *database.Course) { c.Chapters[0].Name = long }, 400, "chapters[0].name"},
		{"ChapterName100", func(c *database.Course) { c.Chapters[0].Name = longest }, 200, ""},
		{"NullModule", func(c *database.Course) { c.Chapters[0].Modules = append(c.Chapters[0].Modules, nil) }, 400, "chapters[0].modules[1]"},
		{"EmptyModuleId", func(c *database.Course) { module0(c).Id = "" }, 400, "chapters[0].modules[0].id"},
		{"ModuleId101", func(c *database.Course) { module0(c).Id = long }, 400, "chapters[0].modules[0].id"},
		{"ModuleId100", func(c *database.Course) { module0(c).Id = longest }, 200, ""},
		{"ModuleName101", func(c *database.Course) { module0(c).Name = long }, 400, "chapters[0].modules[0].name"},
		{"ModuleName100", func(c *database.Course) { module0(c).Name = longest }, 200, ""},
		{"UnknownBoardOrientation", func(c *database.Course) { module0(c).BoardOrientation = "red" }, 400, "chapters[0].modules[0].boardOrientation"},
		{"BoardOrientationWhite", func(c *database.Course) { module0(c).BoardOrientation = "white" }, 200, ""},
		{"BoardOrientationBlack", func(c *database.Course) { module0(c).BoardOrientation = "black" }, 200, ""},
		{"BoardOrientationEmpty", func(c *database.Course) { module0(c).BoardOrientation = "" }, 200, ""},
	}

	cases := coursetest.LoadCases(t)
	for _, tc := range table {
		t.Run(tc.name, func(t *testing.T) {
			r := cases.Repository(t, "memberDraftA")
			useRepository(t, r)
			body := cases.Course(t, "memberDraftA")
			tc.edit(&body)

			resp := put(t, "memberA", mustJSON(t, body))

			coursetest.CheckResponse(t, resp, coursetest.Want{Status: tc.status, MessageIncludes: tc.field})
			if tc.status != 200 && r.Puts != 0 {
				t.Errorf("a refused body was stored")
			}
			if tc.status == 200 && decodeCourse(t, resp.Body).Status == "" {
				t.Errorf("status was stored empty")
			}
		})
	}
}

func TestMemberCourseIds(t *testing.T) {
	table := []struct {
		name   string
		caller string
		id     string
		status int
	}{
		{"ForeignUsernamePrefix", "memberB", "memberA.abcdefgh", 403},
		{"UsernameWithoutDot", "memberB", "memberBabcdefgh", 403},
		{"NoUsernamePrefix", "memberB", "abcdefgh-1234", 403},
		{"Suffix7", "memberB", "memberB.abcdefg", 400},
		{"Suffix8", "memberB", "memberB.abcdefgh", 200},
		{"Suffix40", "memberB", "memberB." + strings.Repeat("a", 40), 200},
		{"Suffix41", "memberB", "memberB." + strings.Repeat("a", 41), 400},
		{"AllowedCharacters", "memberB", "memberB.AZaz09_-", 200},
		{"SuffixWithDot", "memberB", "memberB.abc.defgh", 400},
		{"SuffixWithSpace", "memberB", "memberB.abc defgh", 400},
		{"SuffixWithSlash", "memberB", "memberB.abcdefg/", 400},
		{"SuffixWithNonAscii", "memberB", "memberB.abcdéfgh", 400},
		{"AdminAnyId", "admin", "any id at all", 400},
		{"AdminOwnersIdSuffix7", "admin", "memberA.abcdefg", 400},
		{"AdminOwnersId", "admin", "memberA.abcdefgh", 200},
	}

	cases := coursetest.LoadCases(t)
	for _, tc := range table {
		t.Run(tc.name, func(t *testing.T) {
			r := cases.Repository(t)
			useRepository(t, r)

			resp := put(t, tc.caller, cases.Body(t, "memberDraftA", map[string]any{"id": tc.id}))

			want := coursetest.Want{Status: tc.status}
			if tc.status != 200 {
				want.MessageIncludes = "id"
			}
			coursetest.CheckResponse(t, resp, want)
			if _, stored := r.Stored("MEMBER", tc.id); stored != (tc.status == 200) {
				t.Errorf("stored = %v, want %v", stored, tc.status == 200)
			}
		})
	}

	t.Run("EmptyIdBecomesUsernameDotUUID", func(t *testing.T) {
		r := cases.Repository(t)
		useRepository(t, r)

		resp := put(t, "memberB", cases.Body(t, "memberDraftA", map[string]any{"id": ""}))

		coursetest.CheckResponse(t, resp, coursetest.Want{Status: 200})
		id := decodeCourse(t, resp.Body).Id
		if !regexp.MustCompile(`^memberB\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`).MatchString(id) {
			t.Errorf("id = %q, want memberB, a dot and a UUID", id)
		}
		if stored, ok := r.Stored("MEMBER", id); !ok || stored.Owner != "memberB" {
			t.Errorf("stored = %+v, %v; want a course owned by memberB", stored, ok)
		}
	})

	t.Run("AdminEmptyIdTakesTheOwnersUsername", func(t *testing.T) {
		r := cases.Repository(t)
		useRepository(t, r)

		resp := put(t, "admin", cases.Body(t, "memberDraftA", map[string]any{"id": ""}))

		coursetest.CheckResponse(t, resp, coursetest.Want{Status: 200})
		c := decodeCourse(t, resp.Body)
		if !regexp.MustCompile(`^memberA\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`).MatchString(c.Id) || c.Owner != "memberA" {
			t.Errorf("id = %q, owner = %q; want memberA, a dot and a UUID", c.Id, c.Owner)
		}
	})

	t.Run("AdminIdFollowsTheOwnerTheCourseCarries", func(t *testing.T) {
		cases := coursetest.LoadCases(t)
		for _, tc := range []struct {
			name   string
			owner  string
			id     string
			status int
		}{
			{"OwnerSetInTheBody", "memberB", "memberB.abcdefgh", 200},
			{"IdUnderTheCaller", "memberB", "admin.abcdefgh", 400},
			{"IdUnderTheBodysFormerOwner", "memberB", "memberA.abcdefgh", 400},
			{"OwnerFallsBackToTheAdmin", "", "admin.abcdefgh", 200},
		} {
			t.Run(tc.name, func(t *testing.T) {
				r := cases.Repository(t)
				useRepository(t, r)

				resp := put(t, "admin", cases.Body(t, "memberDraftA", map[string]any{"id": tc.id, "owner": tc.owner}))

				want := coursetest.Want{Status: tc.status}
				if tc.status != 200 {
					want.MessageIncludes = "id"
				}
				coursetest.CheckResponse(t, resp, want)
			})
		}
	})

	t.Run("DeletedIdIsReusedOnlyByItsOwner", func(t *testing.T) {
		const id = "memberA.recreated-1"
		r := cases.Repository(t)
		useRepository(t, r)
		r.Store(database.Course{Type: database.Member, Id: id, Owner: "memberA", Name: "Deleted"})
		delete(r.Courses, "MEMBER/"+id)

		other := put(t, "memberB", cases.Body(t, "memberDraftA", map[string]any{"id": id}))
		owner := put(t, "memberA", cases.Body(t, "memberDraftA", map[string]any{"id": id}))

		coursetest.CheckResponse(t, other, coursetest.Want{Status: 403, MessageIncludes: "id"})
		coursetest.CheckResponse(t, owner, coursetest.Want{Status: 200})
		if stored, _ := r.Stored("MEMBER", id); stored.Owner != "memberA" {
			t.Errorf("owner = %q, want memberA", stored.Owner)
		}
	})
}

// A PUT for another member's course must return the same 403 whether or not the
// course exists. Checking the prefix before reading the course also keeps a
// read error from changing the response.
func TestForeignMemberIdRevealsNothing(t *testing.T) {
	cases := coursetest.LoadCases(t)
	const foreign = "memberA.draft-0001"

	exists := cases.Repository(t, "memberDraftA")
	useRepository(t, exists)
	existing := put(t, "memberB", cases.Body(t, "memberDraftA", map[string]any{"id": foreign}))

	missing := cases.Repository(t)
	missing.GetErr = errors.New(500, "the stored item was read", "")
	useRepository(t, missing)
	absent := put(t, "memberB", cases.Body(t, "memberDraftA", map[string]any{"id": foreign}))

	if existing.StatusCode != 403 || !reflect.DeepEqual(existing, absent) {
		t.Errorf("existing course: %d %s\nmissing course:  %d %s\nwant the same 403", existing.StatusCode, existing.Body, absent.StatusCode, absent.Body)
	}
	if exists.Puts != 0 || missing.Puts != 0 {
		t.Errorf("a refused write stored something")
	}
}

func TestRevisionWithoutStoredCourse(t *testing.T) {
	table := []struct {
		name   string
		caller string
		body   string
		patch  map[string]any
	}{
		{"Member", "memberA", "memberDraftA", map[string]any{"id": "memberA.deleted-1", "revision": "0123456789abcdef"}},
		{"MemberWithoutId", "memberA", "memberDraftA", map[string]any{"id": "", "revision": "0123456789abcdef"}},
		{"AdminMemberCourse", "admin", "memberDraftA", map[string]any{"id": "memberA.deleted-1", "revision": "0123456789abcdef"}},
		{"AdminOtherType", "admin", "dojoCourse", map[string]any{"id": "deleted-opening", "revision": "0123456789abcdef"}},
	}

	cases := coursetest.LoadCases(t)
	for _, tc := range table {
		t.Run(tc.name, func(t *testing.T) {
			r := cases.Repository(t)
			useRepository(t, r)

			resp := put(t, tc.caller, cases.Body(t, tc.body, tc.patch))

			coursetest.CheckResponse(t, resp, coursetest.Want{Status: 404, MessageIncludes: "This course no longer exists."})
			if r.Puts != 0 || len(r.Courses) != 0 {
				t.Errorf("a course was written: %v", r.Courses)
			}
		})
	}
}

func TestMemberCapCountsEveryPage(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, owned := range []int{19, 20} {
		t.Run(fmt.Sprintf("Owns%d", owned), func(t *testing.T) {
			r := cases.Repository(t, "dojoCourse", "memberDraftA")
			for i := range owned {
				r.Store(database.Course{Type: database.Member, Id: fmt.Sprintf("memberB.owned-%02d", i), Owner: "memberB", Name: "Owned"})
			}
			r.PageSize = 3
			useRepository(t, r)

			resp := put(t, "memberB", cases.Body(t, "memberDraftA", map[string]any{"id": "memberB.one-more"}))

			if owned < memberCourseLimit {
				coursetest.CheckResponse(t, resp, coursetest.Want{Status: 200})
			} else {
				coursetest.CheckResponse(t, resp, coursetest.Want{Status: 400, MessageIncludes: "20"})
			}
		})
	}
}

// The write must reject the save if the owner changed after the read.
func TestMemberSaveKeepsTheOwnerCondition(t *testing.T) {
	cases := coursetest.LoadCases(t)
	r := cases.Repository(t, "memberDraftA")
	r.BeforePut = func(r *coursetest.Repository) {
		taken := cases.Course(t, "memberDraftA")
		taken.Owner = "memberB"
		r.Store(taken)
		r.BeforePut = nil
	}
	useRepository(t, r)

	resp := put(t, "memberA", cases.Body(t, "memberDraftA", map[string]any{"name": "Saved after the owner changed"}))

	coursetest.CheckResponse(t, resp, coursetest.Want{Status: 403})
	if stored, _ := r.Stored("MEMBER", "memberA.draft-0001"); stored.Owner != "memberB" || stored.Name == "Saved after the owner changed" {
		t.Errorf("stored = %q owned by %q, want the other owner's course untouched", stored.Name, stored.Owner)
	}
}

// The required role depends on the course type, so the handler must parse the
// body before checking the caller's role.
func TestMalformedBodyAnswers400ForEveryCaller(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, caller := range []string{"free", "memberA", "coach", "admin"} {
		t.Run(caller, func(t *testing.T) {
			useRepository(t, cases.Repository(t))

			resp := put(t, caller, `{"type": "MEMBER", "name": `)

			coursetest.CheckResponse(t, resp, coursetest.Want{Status: 400})
		})
	}
}

// A replica may still be missing a new course. The next save must find it to
// apply the edit or report a revision conflict.
func TestSaveRightAfterCreateReadsTheCourse(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, tc := range []struct {
		name     string
		revision func(saved string) string
		want     int
	}{
		{"Update", func(saved string) string { return saved }, 200},
		{"Conflict", func(string) string { return "0123456789abcdef" }, 409},
	} {
		t.Run(tc.name, func(t *testing.T) {
			r := cases.Repository(t)
			r.Lagging = true
			useRepository(t, r)
			created := put(t, "memberA", cases.Body(t, "memberDraftA", nil))
			coursetest.CheckResponse(t, created, coursetest.Want{Status: 200})
			saved := decodeCourse(t, created.Body)

			resp := put(t, "memberA", cases.Body(t, "memberDraftA", map[string]any{
				"name":     "Renamed",
				"revision": tc.revision(saved.Revision),
			}))

			coursetest.CheckResponse(t, resp, coursetest.Want{Status: tc.want})
		})
	}
}

func TestFailedReadOfTheStoredCourseAnswers500(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, tc := range []struct{ caller, body string }{{"memberA", "memberDraftA"}, {"coach", "coachCourse"}, {"admin", "dojoCourse"}} {
		t.Run(tc.caller, func(t *testing.T) {
			r := cases.Repository(t, tc.body)
			r.GetErr = errors.New(500, "Temporary server error", "")
			useRepository(t, r)

			resp := put(t, tc.caller, cases.Body(t, tc.body, nil))

			coursetest.CheckResponse(t, resp, coursetest.Want{Status: 500})
			if r.Puts != 0 {
				t.Errorf("the course was written after a failed read")
			}
		})
	}
}

func TestConditionalWriteReturnsConcurrentResultUnderLag(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, race := range []string{"renamed", "deleted"} {
		t.Run(race, func(t *testing.T) {
			r := cases.Repository(t)
			r.Lagging = true
			useRepository(t, r)
			saved := put(t, "memberA", cases.Body(t, "memberDraftA", nil))
			coursetest.CheckResponse(t, saved, coursetest.Want{Status: 200})
			c := decodeCourse(t, saved.Body)
			base := c.Revision
			var winner database.Course
			r.BeforePut = func(r *coursetest.Repository) {
				r.BeforePut = nil
				if race == "deleted" {
					if _, err := r.DeleteCourse("MEMBER", c.Id, c.Owner); err != nil {
						t.Fatal(err)
					}
				} else {
					winner = c
					winner.Name = "Concurrent winner"
					winner.Revision = database.CourseRevision(base, &winner)
					if err := r.SetCourse(&winner, base); err != nil {
						t.Fatal(err)
					}
				}
			}
			c.Name = "Stale update"
			response := put(t, "memberA", mustJSON(t, c))
			stored, exists := r.Stored("MEMBER", c.Id)
			if race == "deleted" {
				coursetest.CheckResponse(t, response, coursetest.Want{Status: 404})
				if exists || r.Puts != 1 {
					t.Fatalf("course exists=%t, puts=%d after concurrent delete", exists, r.Puts)
				}
				return
			}
			coursetest.CheckResponse(t, response, coursetest.Want{Status: 409})
			var result conflictResponse
			if err := json.Unmarshal([]byte(response.Body), &result); err != nil {
				t.Fatal(err)
			}
			if diff := cmp.Diff(&winner, result.Course); diff != "" {
				t.Errorf("conflict course (-winner +response):\n%s", diff)
			}
			if !exists || stored.Revision != winner.Revision || r.Puts != 2 {
				t.Errorf("stored revision=%s, puts=%d after concurrent rename", stored.Revision, r.Puts)
			}
		})
	}
}

func TestMilestoneContract(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, tc := range []struct {
		name, mode, sectionDescription, sectionTasks, pgn string
		status                                            int
	}{
		{"keepFields", "section", "Consider the ending.", "Compare.\nAnnotate.", "[StudyMilestoneTasks \"Compare%0AAnnotate\"]\n\n*", 200},
		{"unknownMode", "position", "", "", "*", 400},
		{"longSectionTasks", "off", "", strings.Repeat("😀", 1000) + "!", "*", 400},
		{"longSectionDescription", "", strings.Repeat("a", 2001), "", "*", 400},
		{"longChapterTasks", "section", "", "", "[StudyMilestoneTasks \"" + strings.Repeat("a", 2001) + "\"]\n\n*", 400},
		{"invalidEscapeStaysLiteral", "chapter", "", "", "[StudyMilestoneDescription \"" + strings.Repeat("%FF", 667) + "\"]\n\n*", 400},
		{"adjacentHeaderTags", "chapter", "", "", "[Event \"Test\"] [StudyMilestoneTasks\v \"" + strings.Repeat("a", 2001) + "\"]\n\n*", 400},
		{"tagQuotedInComment", "chapter", "", "", "1. e4 { [StudyMilestoneDescription \"" + strings.Repeat("a", 2001) + "\"] } *", 200},
		{"encodedChapterLimit", "chapter", "", "", "[StudyMilestoneDescription \"" + strings.Repeat("%25", 2000) + "\"]\n\n*", 200},
	} {
		t.Run(tc.name, func(t *testing.T) {
			r := cases.Repository(t, "memberDraftA")
			useRepository(t, r)
			body := cases.Course(t, "memberDraftA")
			module0(&body).Pgns = []string{tc.pgn}
			body.MilestoneMode = tc.mode
			body.Chapters[0].MilestoneDescription = tc.sectionDescription
			body.Chapters[0].MilestoneTasks = tc.sectionTasks
			resp := put(t, "memberA", mustJSON(t, body))
			coursetest.CheckResponse(t, resp, coursetest.Want{Status: tc.status})
			if tc.status == 200 {
				saved := decodeCourse(t, resp.Body)
				section := saved.Chapters[0]
				if saved.MilestoneMode != tc.mode || section.MilestoneDescription != tc.sectionDescription || section.MilestoneTasks != tc.sectionTasks || module0(&saved).Pgns[0] != tc.pgn {
					t.Error("saved course lost milestone fields")
				}
			}
		})
	}
}

func TestListUsesTheDerivedMilestoneCount(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, name := range []string{"memberDraftA", "coachCourse"} {
		t.Run(name, func(t *testing.T) {
			r := cases.Repository(t, name)
			useRepository(t, r)
			course := cases.Course(t, name)
			course.Chapters = []*database.Chapter{
				{Modules: []*database.CourseModule{{Id: "a", Pgns: []string{" ", "\ufeff", "*", "1. d4 *"}}}},
				{Modules: []*database.CourseModule{{Id: "b", Pgns: []string{"\u0085"}}}},
				{},
			}
			for _, tc := range []struct {
				mode  string
				count int
			}{
				{"chapter", 3}, {"section", 2}, {"off", 0}, {"", 0},
			} {
				course.MilestoneMode = tc.mode
				course.MilestoneCount = 99
				course = mustSave(t, r, "admin", course)
				rows, _, err := r.ListCourses(string(course.Type), "", false)
				if err != nil || len(rows) != 1 {
					t.Fatalf("list returned %v, %v", rows, err)
				}
				if got := rows[0].MilestoneCount; got != tc.count {
					t.Errorf("mode %q: listed count = %d, want %d", tc.mode, got, tc.count)
				}
			}
		})
	}
}
