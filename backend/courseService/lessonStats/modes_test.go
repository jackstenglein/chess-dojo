package main

import (
	"fmt"
	"slices"
	"strings"
	"testing"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

// Match the Reader's escapeText for the characters used in these fixtures.
var tagEncoder = strings.NewReplacer(
	"%", "%25", "[", "%5B", "]", "%5D", "{", "%7B", "}", "%7D", "(", "%28", ")", "%29", `\`, "%5C", `"`, "%22",
)

func sectionsTag(value string) string {
	return fmt.Sprintf(`[StudySectionSettings "%s"]`, tagEncoder.Replace(value))
}

func gameWith(key string, tags ...string) string {
	return fmt.Sprintf("[StudyKey \"%s\"]\n%s\n\n1. e4 e5 *", key, strings.Join(tags, "\n"))
}

func chapterOf(moduleId string, pgns ...string) *database.Chapter {
	return &database.Chapter{Modules: []*database.CourseModule{{Id: moduleId, Pgns: pgns}}}
}

func TestLessonModes(t *testing.T) {
	lessonOnly := []string{"lesson"}
	for name, tc := range map[string]struct {
		opening string
		offered []string
		section string
		tags    []string
		want    bool
	}{
		"NoSettings":                   {},
		"CourseOpening":                {opening: "lesson", want: true},
		"CourseOpeningOffersNothing":   {opening: "lesson", offered: []string{}, want: true},
		"CourseOffers":                 {opening: "memorize", offered: []string{"read", "lesson"}, want: true},
		"CourseOffersOtherModes":       {opening: "read", offered: []string{"read", "solve", "memorize", "book"}},
		"CourseModesAreExact":          {opening: "Lesson", offered: []string{"LESSON", " lesson", "read,lesson"}},
		"SectionOpening":               {opening: "read", section: `{"m":"lesson"}`, want: true},
		"SectionOpeningOffersNothing":  {section: `{"m":"lesson","o":""}`, want: true},
		"SectionOpeningBeforeCourse":   {opening: "lesson", section: `{"m":"book"}`},
		"SectionOpeningKeepsChoices":   {offered: lessonOnly, section: `{"m":"book"}`, want: true},
		"SectionOffers":                {opening: "read", offered: []string{}, section: `{"o":"read,lesson"}`, want: true},
		"SectionOffersNothing":         {offered: lessonOnly, section: `{"o":""}`},
		"SectionOffersOtherModes":      {offered: lessonOnly, section: `{"o":"read,memorize"}`},
		"SectionChoicesKeepOpening":    {opening: "lesson", section: `{"o":"read"}`, want: true},
		"UnknownSectionModesInherit":   {offered: lessonOnly, section: `{"m":"quiz","o":"quiz"}`, want: true},
		"NullSectionModesInherit":      {offered: lessonOnly, section: `{"m":null,"o":null}`, want: true},
		"ItemOpening":                  {opening: "read", offered: []string{}, section: `{"m":"read","o":""}`, tags: []string{`[StudyMode "LESSON"]`}, want: true},
		"ItemOpeningBeforeSection":     {opening: "lesson", section: `{"m":"lesson"}`, tags: []string{`[StudyMode "memorize"]`}},
		"ItemOpeningKeepsChoices":      {section: `{"o":"lesson"}`, tags: []string{`[StudyMode "read"]`}, want: true},
		"UnknownItemOpeningInherits":   {section: `{"m":"lesson"}`, tags: []string{`[StudyMode "quiz"]`}, want: true},
		"AllowedModes":                 {offered: []string{}, section: `{"o":""}`, tags: []string{`[StudyAllowedModes "read, Lesson"]`}, want: true},
		"AllowedOtherModes":            {offered: lessonOnly, section: `{"o":"lesson"}`, tags: []string{`[StudyAllowedModes "memorize"]`}},
		"AllowedNone":                  {offered: lessonOnly, section: `{"o":"lesson"}`, tags: []string{`[StudyAllowedModes "none"]`}},
		"AllowedNoneKeepsOpening":      {opening: "lesson", tags: []string{`[StudyAllowedModes "none"]`}, want: true},
		"AllowedBeforeOlder":           {tags: []string{`[StudyOfferedModes "own"]`, `[StudyAllowedModes "lesson"]`}, want: true},
		"UnknownAllowedModesInherit":   {section: `{"o":"lesson"}`, tags: []string{`[StudyAllowedModes "quiz"]`}, want: true},
		"UnknownAllowedModesUseOlder":  {section: `{"o":"lesson"}`, tags: []string{`[StudyAllowedModes "quiz"]`, `[StudyOfferedModes "own"]`}},
		"OlderOwn":                     {offered: lessonOnly, section: `{"o":"lesson"}`, tags: []string{`[StudyOfferedModes "own"]`}},
		"OlderOwnKeepsOpening":         {section: `{"m":"lesson"}`, tags: []string{`[StudyOfferedModes "own"]`}, want: true},
		"OlderModes":                   {offered: lessonOnly, section: `{"o":"lesson"}`, tags: []string{`[StudyOfferedModes "read,solve"]`}},
		"OlderModesCannotAddLesson":    {offered: lessonOnly, tags: []string{`[StudyOfferedModes "read,lesson"]`}},
		"OlderLessonAloneAddsNothing":  {tags: []string{`[StudyOfferedModes "lesson"]`}},
		"OlderLessonAloneIsNotAPolicy": {offered: lessonOnly, tags: []string{`[StudyOfferedModes "lesson"]`}, want: true},
	} {
		t.Run(name, func(t *testing.T) {
			// Another section's game carries the settings.
			carrier := gameWith("carrier")
			if tc.section != "" {
				carrier = gameWith("carrier", sectionsTag(`{"v":1,"s":{"m1":`+tc.section+`}}`))
			}
			course := &database.Course{
				DefaultMode:  tc.opening,
				OfferedModes: tc.offered,
				ItemsKeyed:   true,
				Chapters:     []*database.Chapter{chapterOf("m1", gameWith("game", tc.tags...)), chapterOf("m2", carrier)},
			}
			if _, ok := findLesson(course, "game"); ok != tc.want {
				t.Errorf("found = %v, want %v", ok, tc.want)
			}
		})
	}
}

func TestSectionSettingsTag(t *testing.T) {
	const grant = `{"v":1,"s":{"m1":{"m":"lesson","o":"lesson"}}}`
	for name, tc := range map[string]struct {
		carriers []string
		want     bool
	}{
		"Valid":           {carriers: []string{sectionsTag(grant)}, want: true},
		"Escaped":         {carriers: []string{`[StudySectionSettings "%7B%22v%22:1,%22s%22:%7B%22m1%22:%7B%22o%22:%22lesson%22%7D%7D%7D"]`}, want: true},
		"SkipsInvalid":    {carriers: []string{sectionsTag("{"), sectionsTag(`{"v":1}`), sectionsTag(grant)}, want: true},
		"FirstValidWins":  {carriers: []string{sectionsTag(`{"v":1,"s":{}}`), sectionsTag(grant)}},
		"NewerVersion":    {carriers: []string{sectionsTag(`{"v":2,"s":{"m1":{"m":"lesson"}}}`), sectionsTag(grant)}},
		"InTheMoves":      {carriers: []string{"\n1. d4 {" + sectionsTag(grant) + "} d5"}},
		"BackslashQuotes": {carriers: []string{`[StudySectionSettings "` + strings.ReplaceAll(grant, `"`, `\"`) + `"]`}},
		"Empty":           {carriers: []string{sectionsTag("")}},
		"Null":            {carriers: []string{sectionsTag("null")}},
		"List":            {carriers: []string{sectionsTag("[" + grant + "]")}},
		"TrailingText":    {carriers: []string{sectionsTag(grant + "{}")}},
		"NoVersion":       {carriers: []string{sectionsTag(`{"s":{"m1":{"m":"lesson"}}}`)}},
		"OldVersion":      {carriers: []string{sectionsTag(`{"v":0,"s":{"m1":{"m":"lesson"}}}`)}},
		"TextVersion":     {carriers: []string{sectionsTag(`{"v":"1","s":{"m1":{"m":"lesson"}}}`)}},
		"KeysInCapitals":  {carriers: []string{sectionsTag(`{"V":1,"S":{"m1":{"m":"lesson"}}}`)}},
		"FieldInCapitals": {carriers: []string{sectionsTag(`{"v":1,"s":{"m1":{"M":"lesson","O":"lesson"}}}`)}},
		"ModeInCapitals":  {carriers: []string{sectionsTag(`{"v":1,"s":{"m1":{"m":"Lesson","o":"Lesson"}}}`)}},
		"SpaceInTheList":  {carriers: []string{sectionsTag(`{"v":1,"s":{"m1":{"o":"read, lesson"}}}`)}},
		"ListsOfModes":    {carriers: []string{sectionsTag(`{"v":1,"s":{"m1":{"m":["lesson"],"o":["lesson"]}}}`)}},
		"TextEntry":       {carriers: []string{sectionsTag(`{"v":1,"s":{"m1":"lesson"}}`)}},
		"ListOfSections":  {carriers: []string{sectionsTag(`{"v":1,"s":[{"m":"lesson"}]}`)}},
		"AnotherSection":  {carriers: []string{sectionsTag(`{"v":1,"s":{"m2":{"m":"lesson"},"M1":{"m":"lesson"},"c0":{"m":"lesson"}}}`)}},
	} {
		t.Run(name, func(t *testing.T) {
			pgns := []string{" \n"}
			for i, tag := range tc.carriers {
				pgns = append(pgns, gameWith(fmt.Sprintf("carrier%d", i), tag))
			}
			course := &database.Course{
				ItemsKeyed: true,
				Chapters:   []*database.Chapter{chapterOf("m1", gameWith("game")), chapterOf("m2", pgns...)},
			}
			if _, ok := findLesson(course, "game"); ok != tc.want {
				t.Errorf("found = %v, want %v", ok, tc.want)
			}
		})
	}
}

func TestSectionIds(t *testing.T) {
	course := &database.Course{Chapters: []*database.Chapter{
		nil,
		{Modules: []*database.CourseModule{nil, {}, {Id: "dup"}, {Id: "other"}}},
		chapterOf("dup"),
		chapterOf("dup"),
		{},
		chapterOf("c0"),
		chapterOf(""),
	}}
	want := []string{"c0", "dup", "dup~2", "dup~3", "c4", "c0~2", "c6"}
	if got := sectionIds(course); !slices.Equal(got, want) {
		t.Errorf("sectionIds = %q, want %q", got, want)
	}
}

func TestSectionsOfItemsWithoutKeys(t *testing.T) {
	const moves = "1. e4 e5 *"
	course := &database.Course{Chapters: []*database.Chapter{
		nil,
		chapterOf("m1", moves),
		chapterOf("m1", moves),
		chapterOf("", moves),
		chapterOf("50% (é)", moves),
		chapterOf("last", sectionsTag(`{"v":1,"s":{"m1~2":{"m":"lesson"},"c3":{"o":"lesson"},"50% (é)":{"o":"lesson"}}}`)+"\n\n"+moves),
	}}
	for id, want := range map[string]bool{
		"m1/0": false, "m1/0~2": true, "c3-m0/0": true, "50% (é)/0": true, "last/0": false,
	} {
		if _, ok := findLesson(course, id); ok != want {
			t.Errorf("%s: found = %v, want %v", id, ok, want)
		}
	}
}
