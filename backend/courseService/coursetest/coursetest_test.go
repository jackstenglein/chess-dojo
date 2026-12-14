package coursetest

import (
	"encoding/json"
	"os"
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

// summaryIndexAttributes reads the NonKeyAttributes of CourseSummaryIndex from
// serverless.yml, plus the two key attributes.
func summaryIndexAttributes(t *testing.T, index string) []string {
	t.Helper()
	data, err := os.ReadFile("../serverless.yml")
	if err != nil {
		t.Fatal(err)
	}
	lines := strings.Split(string(data), "\n")
	start := slices.IndexFunc(lines, func(l string) bool { return strings.TrimSpace(l) == "- IndexName: "+index })
	if start < 0 {
		t.Fatalf("no %s in serverless.yml", index)
	}
	attrs := []string{"type", "id"}
	inList := false
	for _, l := range lines[start:] {
		trimmed := strings.TrimSpace(l)
		if trimmed == "NonKeyAttributes:" {
			inList = true
			continue
		}
		if !inList {
			continue
		}
		name, ok := strings.CutPrefix(l, "                - ")
		if !ok {
			break
		}
		attrs = append(attrs, name)
	}
	slices.Sort(attrs)
	return attrs
}

func everyFieldSet(t *testing.T) database.Course {
	t.Helper()
	c := database.Course{
		Type:                     database.Member,
		Id:                       "memberA.course-1",
		Owner:                    "memberA",
		OwnerDisplayName:         "Member A",
		StripeId:                 "acct",
		Name:                     "Name",
		Description:              "Description",
		WhatsIncluded:            []string{"Everything"},
		Color:                    database.CourseColor_White,
		Cohorts:                  []database.DojoCohort{"1500-1600"},
		CohortRange:              "1500-1600",
		IncludedWithSubscription: true,
		AvailableForFreeUsers:    true,
		PurchaseOptions:          []database.CoursePurchaseOption{{Name: "Course", FullPrice: 100}},
		Chapters:                 []*database.Chapter{{Name: "One"}},
		ImageUrl:                 "https://example.com/i.png",
		CoverURL:                 "https://pictures.example/cover.png",
		About:                    &database.CourseAbout{{Key: "introduction", Text: "Members"}},
		VideoUrl:                 "https://example.com/v",
		Status:                   database.CourseStatusPublished,
		HideChapterIndices:       true,
		HideModuleIndices:        true,
		AllowExport:              true,
		Revision:                 "0123456789abcdef",
		DefaultMode:              "solve",
		OfferedModes:             []string{"solve"},
		Kind:                     "opening",
		ItemsKeyed:               true,
		MilestoneMode:            "chapter",
		MilestoneCount:           1,
	}
	v := reflect.ValueOf(c)
	for i := range v.NumField() {
		if v.Field(i).IsZero() {
			t.Fatalf("everyFieldSet leaves Course.%s empty", v.Type().Field(i).Name)
		}
	}
	return c
}

func TestSummaryKeepsExactlyTheProjectedAttributes(t *testing.T) {
	b, err := json.Marshal(Summary(everyFieldSet(t)))
	if err != nil {
		t.Fatal(err)
	}
	var fields map[string]any
	if err := json.Unmarshal(b, &fields); err != nil {
		t.Fatal(err)
	}
	var kept []string
	for name, value := range fields {
		if value != nil && !reflect.ValueOf(value).IsZero() {
			kept = append(kept, name)
		}
	}
	slices.Sort(kept)

	if want := summaryIndexAttributes(t, "CourseSummaryIndex"); !slices.Equal(kept, want) {
		t.Errorf("Summary keeps %v, CourseSummaryIndex projects %v", kept, want)
	}
}

func TestSummaryIndexDuringBackfill(t *testing.T) {
	old := summaryIndexAttributes(t, "SummaryIndex")
	if !slices.Contains(old, "owner") || !slices.Contains(old, "status") || !slices.Contains(old, "imageUrl") {
		t.Fatalf("missing fields for existing list filters or images: %v", old)
	}
	want := append(old, "coverUrl", "kind", "milestoneCount")
	slices.Sort(want)
	if got := summaryIndexAttributes(t, "CourseSummaryIndex"); !slices.Equal(got, want) {
		t.Errorf("new projection %v, want %v", got, want)
	}
}
