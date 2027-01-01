package main

import (
	"encoding/json"
	"maps"
	"strings"
	"testing"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/courseService/coursetest"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

func guide(fields ...database.CourseAboutField) *database.CourseAbout {
	a := database.CourseAbout(fields)
	return &a
}

func TestAboutAttributionWithoutText(t *testing.T) {
	cases := coursetest.LoadCases(t)
	r := cases.Repository(t, "memberDraftA")
	useRepository(t, r)
	c := cases.Course(t, "memberDraftA")
	for _, tc := range []struct {
		field       database.CourseAboutField
		name, value string
	}{
		{database.CourseAboutField{Author: " Paul Morphy "}, "author", "Paul Morphy"},
		{database.CourseAboutField{SourceLabel: " Workbook "}, "sourceLabel", "Workbook"},
		{database.CourseAboutField{SourceURL: " https://example.org "}, "sourceUrl", "https://example.org"},
	} {
		tc.field.Key = "introduction"
		c.About = guide(tc.field)
		c = mustSave(t, r, "memberA", c)
		if c.About == nil || len(*c.About) != 5 {
			t.Fatalf("lost the introduction with only %s", tc.name)
		}
		var got map[string]string
		if err := json.Unmarshal([]byte(mustJSON(t, (*c.About)[0])), &got); err != nil {
			t.Fatal(err)
		}
		if !maps.Equal(got, map[string]string{"key": "introduction", tc.name: tc.value}) {
			t.Fatalf("unexpected introduction with %s: %v", tc.name, got)
		}
	}
	c.About = guide(database.CourseAboutField{Key: "introduction", Author: " ", SourceLabel: " ", SourceURL: " "})
	if got := mustSave(t, r, "memberA", c); got.About != nil {
		t.Fatal("blank attribution kept the empty guide")
	}
}

func TestAboutSettingsRoundTrip(t *testing.T) {
	cases := coursetest.LoadCases(t)
	r := cases.Repository(t, "memberDraftA")
	useRepository(t, r)
	c := cases.Course(t, "memberDraftA")
	c.CoverURL = "https://pictures.example/stored"
	r.Store(c)
	c.About = guide(database.CourseAboutField{Key: "introduction", Text: " Study the fork. "}, database.CourseAboutField{Key: "references", Title: " Books ", Hidden: true}, database.CourseAboutField{Key: "steps", Steps: []string{" Inspect checks "}})
	for _, kind := range []string{"middlegame", "endgame", "games", "opening", "tactics", "lesson", ""} {
		c.Kind = kind
		c.CoverURL = "https://third-party.example/image"
		c = mustSave(t, r, "memberA", c)
		f := *c.About
		if len(f) != 5 || f[0].Text != "Study the fork." || f[1].Key != "references" || f[1].Title != "Books" || !f[1].Hidden || f[2].Steps[0] != "Inspect checks" || c.Kind != kind || c.CoverURL != "https://pictures.example/stored" {
			t.Fatalf("invalid stored settings %v", f)
		}
	}
	c.About = guide(database.CourseAboutField{Key: "introduction"})
	if got := mustSave(t, r, "memberA", c); got.About != nil {
		t.Fatal("empty default questions persisted")
	}
}
func TestInvalidAbout(t *testing.T) {
	first := database.CourseAboutField{Key: "introduction"}
	for _, field := range []database.CourseAboutField{
		{Key: "unknown"}, {Key: "introduction"},
		{Key: "steps", Title: strings.Repeat("x", 101)}, {Key: "steps", Text: "wrong shape"},
		{Key: "steps", Steps: []string{"a", "b", "c", "d", "e"}}, {Key: "steps", Steps: []string{strings.Repeat("♞", 161)}},
		{Key: "whenToCheck", Text: strings.Repeat("x", 301)},
		{Key: "whenToCheck", Author: "Paul Morphy"},
		{Key: "steps", SourceLabel: "Workbook"},
		{Key: "references", SourceURL: "https://example.org"},
		{Key: "outcomes", Outcomes: []string{"a", "b", "c", "d", "e", "f"}},
		{Key: "outcomes", Outcomes: []string{strings.Repeat("x", 161)}},
		{Key: "references", References: []database.CourseReference{{Label: "a"}, {Label: "b"}, {Label: "c"}, {Label: "d"}}},
		{Key: "references", References: []database.CourseReference{{Label: strings.Repeat("x", 301)}}},
		{Key: "references", References: []database.CourseReference{{URL: "https://example.org"}}},
	} {
		if err := normalizeAbout(&database.Course{About: guide(first, field)}); err == nil {
			t.Fatalf("accepted %v", field)
		}
	}
	for _, a := range []*database.CourseAbout{
		guide(database.CourseAboutField{Key: "introduction", Text: strings.Repeat("x", 321)}),
		guide(database.CourseAboutField{Key: "introduction", Author: strings.Repeat("x", 301)}),
		guide(database.CourseAboutField{Key: "introduction", SourceLabel: strings.Repeat("x", 301)}),
		guide(database.CourseAboutField{Key: "steps"}, first),
	} {
		if normalizeAbout(&database.Course{About: a}) == nil {
			t.Fatal("accepted invalid guide")
		}
	}
	for _, url := range []string{"javascript:alert(1)", "//example.org/book", "https://user:pass@example.org", "https://example.org/" + strings.Repeat("x", 2048), "http://:80", "https://example.org/a b"} {
		if normalizeAbout(&database.Course{About: guide(database.CourseAboutField{Key: "introduction", SourceURL: url})}) == nil {
			t.Fatalf("accepted source URL %s", url)
		}
		if normalizeAbout(&database.Course{About: guide(first, database.CourseAboutField{Key: "references", References: []database.CourseReference{{Label: "Book", URL: url}}})}) == nil {
			t.Fatalf("accepted URL %s", url)
		}
	}
}
func TestAboutRequiresReaderEditor(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, tc := range []struct {
		seed, actor string
		kind        database.CourseType
	}{{"memberDraftA", "admin", database.Member}, {"coachCourse", "coach", database.Study}} {
		r := cases.Repository(t)
		useRepository(t, r)
		c := cases.Course(t, tc.seed)
		c.Type = tc.kind
		r.Store(c)
		c = mustSave(t, r, tc.actor, c)
		c.About = guide(database.CourseAboutField{Key: "introduction", Title: "My title"})
		if put(t, tc.actor, mustJSON(t, c)).StatusCode != 403 {
			t.Fatalf("%s changed protected settings", tc.actor)
		}
	}
}
func TestStudyKindAndCommerceImageCompatibility(t *testing.T) {
	cases := coursetest.LoadCases(t)
	r := cases.Repository(t)
	useRepository(t, r)
	c := cases.Course(t, "dojoCourse")
	c.Type = database.Study
	c.Kind = "original-syllabus"
	c.CoverURL = "https://pictures.example/stored"
	r.Store(c)
	c.About = guide(database.CourseAboutField{Key: "introduction", Text: "Advanced analysis"})
	c.ImageUrl = "https://publisher.example/catalogue.jpg"
	c.CoverURL = "https://third-party.example/cover.jpg"
	c = mustSave(t, r, "admin", c)
	if c.Kind != "original-syllabus" || c.CoverURL != "https://pictures.example/stored" || (*c.About)[0].Text != "Advanced analysis" || c.ImageUrl != "https://publisher.example/catalogue.jpg" {
		t.Fatal("legacy Dojo settings changed")
	}
	c.Kind = "unrecognized-new-kind"
	if put(t, "admin", mustJSON(t, c)).StatusCode != 400 {
		t.Fatal("accepted a new unrecognized kind")
	}
	c.Kind = "middlegame"
	mustSave(t, r, "admin", c)
}

func TestAboutOmissionPreservesAndExplicitClearRemoves(t *testing.T) {
	cases := coursetest.LoadCases(t)
	for _, tc := range []struct {
		name, actor string
		kind        database.CourseType
	}{
		{"memberDraftA", "memberA", database.Member}, {"dojoCourse", "admin", database.Study},
	} {
		r := cases.Repository(t)
		useRepository(t, r)
		c := cases.Course(t, tc.name)
		c.Type = tc.kind
		c.About = guide(database.CourseAboutField{Key: "introduction", Title: "Our notes", Hidden: true})
		r.Store(c)
		c.About = nil
		c.Name = "New title"
		c = mustSave(t, r, tc.actor, c)
		if c.About == nil || (*c.About)[0].Title != "Our notes" {
			t.Fatalf("%s lost a guide when an older client omitted it", tc.actor)
		}
		empty := database.CourseAbout{}
		c.About = &empty
		c = mustSave(t, r, tc.actor, c)
		if c.About != nil {
			t.Fatalf("%s could not clear the last customization", tc.actor)
		}
	}
}
