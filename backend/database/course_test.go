package database

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/aws/aws-sdk-go/aws"
	"github.com/aws/aws-sdk-go/aws/awserr"
	"github.com/aws/aws-sdk-go/aws/credentials"
	"github.com/aws/aws-sdk-go/aws/request"
	"github.com/aws/aws-sdk-go/aws/session"
	"github.com/aws/aws-sdk-go/service/dynamodb"
	"github.com/aws/aws-sdk-go/service/dynamodb/dynamodbattribute"
	"github.com/google/go-cmp/cmp"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
)

func stringValues(values map[string]*dynamodb.AttributeValue) map[string]string {
	out := map[string]string{}
	for k, v := range values {
		out[k] = aws.StringValue(v.S)
	}
	return out
}

func stringNames(names map[string]*string) map[string]string {
	out := map[string]string{}
	for k, v := range names {
		out[k] = aws.StringValue(v)
	}
	return out
}

func revisionFixture() *Course {
	return &Course{
		Type:        Member,
		Id:          "course-1",
		Owner:       "memberA",
		Name:        "Najdorf",
		Status:      CourseStatusDraft,
		DefaultMode: "solve",
		Kind:        "opening",
		Chapters: []*Chapter{{
			Name:    "Main line",
			Modules: []*CourseModule{{Id: "m1", Pgns: []string{"1. e4 c5 *"}}},
		}},
	}
}

func TestCourseRevision(t *testing.T) {
	base := revisionFixture()
	got := CourseRevision("", base)

	if !regexp.MustCompile(`^[0-9a-f]{16}$`).MatchString(got) {
		t.Fatalf("CourseRevision() = %q, want 16 hex characters", got)
	}

	if r := CourseRevision("", revisionFixture()); r != got {
		t.Errorf("same base and content: CourseRevision() = %q, want %q", r, got)
	}

	if r := CourseRevision("0123456789abcdef", revisionFixture()); r == got {
		t.Errorf("same content on another base: CourseRevision() = %q, want a different revision", r)
	}

	withRevision := revisionFixture()
	withRevision.Revision = "0123456789abcdef"
	if r := CourseRevision("", withRevision); r != got {
		t.Errorf("content with a revision: CourseRevision() = %q, want %q", r, got)
	}
	if withRevision.Revision != "0123456789abcdef" {
		t.Errorf("CourseRevision() changed the course's revision to %q", withRevision.Revision)
	}

	changed := revisionFixture()
	changed.Chapters[0].Modules[0].Pgns[0] = "1. e4 c6 *"
	if r := CourseRevision("", changed); r == got {
		t.Errorf("changed content: CourseRevision() = %q, want a different revision", r)
	}

	keyed := revisionFixture()
	keyed.ItemsKeyed = true
	if r := CourseRevision("", keyed); r == got {
		t.Errorf("only itemsKeyed changed: CourseRevision() = %q, want a different revision", r)
	}
}

// TestCourseRevisionBytes checks the exact input to the hash. A TypeScript test
// double must hash the same base, line feed and course JSON without a revision
// field.
func TestCourseRevisionBytes(t *testing.T) {
	course := &Course{Type: Member, Id: "memberA.x", Name: "N", Revision: "ignored"}
	content, err := json.Marshal(Course{Type: Member, Id: "memberA.x", Name: "N"})
	if err != nil {
		t.Fatal(err)
	}
	sum := sha256.Sum256([]byte("abc\n" + string(content)))
	want := hex.EncodeToString(sum[:])[:16]
	if got := CourseRevision("abc", course); got != want {
		t.Errorf("CourseRevision() = %q, want %q", got, want)
	}
}

func TestPutCourseInput(t *testing.T) {
	table := []struct {
		name         string
		base         string
		requireOwner bool
		condition    string
		names        map[string]string
		values       map[string]string
	}{
		{
			name:      "AdminCreateOrLegacy",
			condition: "attribute_not_exists(#revision) OR #revision = :next",
			names:     map[string]string{"#revision": "revision"},
			values:    map[string]string{":next": "next-revision"},
		},
		{
			name:      "AdminUpdate",
			base:      "base-revision",
			condition: "#revision = :base OR #revision = :next",
			names:     map[string]string{"#revision": "revision"},
			values:    map[string]string{":base": "base-revision", ":next": "next-revision"},
		},
		{
			name:         "OwnerCreateOrLegacy",
			requireOwner: true,
			condition:    "(attribute_not_exists(id) OR #owner = :owner) AND (attribute_not_exists(#revision) OR #revision = :next)",
			names:        map[string]string{"#revision": "revision", "#owner": "owner"},
			values:       map[string]string{":next": "next-revision", ":owner": "memberA"},
		},
		{
			name:         "OwnerUpdate",
			base:         "base-revision",
			requireOwner: true,
			condition:    "(attribute_not_exists(id) OR #owner = :owner) AND (#revision = :base OR #revision = :next)",
			names:        map[string]string{"#revision": "revision", "#owner": "owner"},
			values:       map[string]string{":base": "base-revision", ":next": "next-revision", ":owner": "memberA"},
		},
	}

	for _, tc := range table {
		t.Run(tc.name, func(t *testing.T) {
			course := revisionFixture()
			course.Revision = "next-revision"

			input, err := putCourseInput(course, tc.base, tc.requireOwner)
			if err != nil {
				t.Fatal(err)
			}

			if got := aws.StringValue(input.ConditionExpression); got != tc.condition {
				t.Errorf("condition = %q, want %q", got, tc.condition)
			}
			if diff := cmp.Diff(tc.names, stringNames(input.ExpressionAttributeNames)); diff != "" {
				t.Errorf("names mismatch (-want +got):\n%s", diff)
			}
			if diff := cmp.Diff(tc.values, stringValues(input.ExpressionAttributeValues)); diff != "" {
				t.Errorf("values mismatch (-want +got):\n%s", diff)
			}
			if got := aws.StringValue(input.TableName); got != courseTable {
				t.Errorf("table = %q, want %q", got, courseTable)
			}
			if got := input.Item["revision"]; got == nil || aws.StringValue(got.S) != "next-revision" {
				t.Errorf("stored revision = %v, want next-revision", got)
			}
		})
	}
}

func TestPutCourseError(t *testing.T) {
	table := []struct {
		name string
		err  error
		want int
	}{
		{name: "Nil", err: nil, want: 0},
		{name: "ConditionFailed", err: &dynamodb.ConditionalCheckFailedException{}, want: 409},
		{name: "ItemTooLarge", err: awserr.New("ValidationException", "Item size has exceeded the maximum allowed size", nil), want: 413},
		{name: "OtherValidation", err: awserr.New("ValidationException", "One or more parameter values were invalid", nil), want: 500},
		{name: "Throttled", err: awserr.New("ProvisionedThroughputExceededException", "slow down", nil), want: 500},
	}

	for _, tc := range table {
		t.Run(tc.name, func(t *testing.T) {
			got := putCourseError(tc.err)
			if tc.want == 0 {
				if got != nil {
					t.Fatalf("putCourseError(nil) = %v, want nil", got)
				}
				return
			}
			var aerr *errors.Error
			if !errors.As(got, &aerr) {
				t.Fatalf("putCourseError() = %v, want *errors.Error", got)
			}
			if aerr.Code != tc.want {
				t.Errorf("code = %d, want %d", aerr.Code, tc.want)
			}
			if aerr.PublicMessage == "" {
				t.Errorf("public message is empty")
			}
		})
	}
}

func TestScanCoursesInputExcludesMemberCourses(t *testing.T) {
	table := []struct {
		name          string
		publishedOnly bool
		filter        string
	}{
		{
			name:          "Admin",
			publishedOnly: false,
			filter:        "#type <> :member",
		},
		{
			name:          "PublishedOnly",
			publishedOnly: true,
			filter:        "#type <> :member AND (attribute_not_exists(#status) OR #status = :published)",
		},
	}

	for _, tc := range table {
		t.Run(tc.name, func(t *testing.T) {
			input := scanCoursesInput(tc.publishedOnly)
			if got := aws.StringValue(input.FilterExpression); got != tc.filter {
				t.Errorf("filter = %q, want %q", got, tc.filter)
			}
			names := map[string]string{"#type": "type"}
			values := map[string]string{":member": "MEMBER"}
			if tc.publishedOnly {
				names["#status"] = "status"
				values[":published"] = "PUBLISHED"
			}
			if diff := cmp.Diff(names, stringNames(input.ExpressionAttributeNames)); diff != "" {
				t.Errorf("names mismatch (-want +got):\n%s", diff)
			}
			if diff := cmp.Diff(values, stringValues(input.ExpressionAttributeValues)); diff != "" {
				t.Errorf("values mismatch (-want +got):\n%s", diff)
			}
			if got := aws.StringValue(input.IndexName); got != "CourseSummaryIndex" {
				t.Errorf("index = %q, want CourseSummaryIndex", got)
			}
		})
	}
}

func TestListMemberCoursesInput(t *testing.T) {
	input := listMemberCoursesInput("memberA")

	if got := aws.StringValue(input.KeyConditionExpression); got != "#type = :type" {
		t.Errorf("key condition = %q", got)
	}
	if got := aws.StringValue(input.FilterExpression); got != "#owner = :owner" {
		t.Errorf("filter = %q", got)
	}
	if diff := cmp.Diff(map[string]string{"#type": "type", "#owner": "owner"}, stringNames(input.ExpressionAttributeNames)); diff != "" {
		t.Errorf("names mismatch (-want +got):\n%s", diff)
	}
	if diff := cmp.Diff(map[string]string{":type": "MEMBER", ":owner": "memberA"}, stringValues(input.ExpressionAttributeValues)); diff != "" {
		t.Errorf("values mismatch (-want +got):\n%s", diff)
	}
	if got := aws.StringValue(input.IndexName); got != "CourseSummaryIndex" {
		t.Errorf("index = %q, want CourseSummaryIndex", got)
	}
}

func TestDeleteCourseInput(t *testing.T) {
	table := []struct {
		name      string
		owner     string
		condition string
		names     map[string]string
		values    map[string]string
	}{
		{
			name:      "Owner",
			owner:     "memberA",
			condition: "#owner = :owner",
			names:     map[string]string{"#owner": "owner"},
			values:    map[string]string{":owner": "memberA"},
		},
		{name: "Admin", owner: "", condition: "attribute_exists(id)", names: map[string]string{}, values: map[string]string{}},
	}

	for _, tc := range table {
		t.Run(tc.name, func(t *testing.T) {
			input := deleteCourseInput("MEMBER", "course-1", tc.owner)
			if got := aws.StringValue(input.ConditionExpression); got != tc.condition {
				t.Errorf("condition = %q, want %q", got, tc.condition)
			}
			if got := aws.StringValue(input.Key["type"].S); got != "MEMBER" {
				t.Errorf("key type = %q", got)
			}
			if got := aws.StringValue(input.Key["id"].S); got != "course-1" {
				t.Errorf("key id = %q", got)
			}
			if diff := cmp.Diff(tc.names, stringNames(input.ExpressionAttributeNames)); diff != "" {
				t.Errorf("names mismatch (-want +got):\n%s", diff)
			}
			if diff := cmp.Diff(tc.values, stringValues(input.ExpressionAttributeValues)); diff != "" {
				t.Errorf("values mismatch (-want +got):\n%s", diff)
			}
			if got := aws.StringValue(input.TableName); got != courseTable {
				t.Errorf("table = %q, want %q", got, courseTable)
			}
		})
	}
}

func TestDeleteCourseError(t *testing.T) {
	var aerr *errors.Error
	if err := deleteCourseError(&dynamodb.ConditionalCheckFailedException{}); !errors.As(err, &aerr) || aerr.Code != 404 {
		t.Errorf("condition failed: got %v, want a 404", err)
	}
	if err := deleteCourseError(awserr.New("InternalServerError", "boom", nil)); !errors.As(err, &aerr) || aerr.Code != 500 {
		t.Errorf("other error: got %v, want a 500", err)
	}
	if err := deleteCourseError(nil); err != nil {
		t.Errorf("nil: got %v, want nil", err)
	}
}

func TestNewCourseFieldsAreOmittedWhenEmpty(t *testing.T) {
	item, err := dynamodbattribute.MarshalMap(&Course{Type: Opening, Id: "legacy"})
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"revision", "defaultMode", "offeredModes", "kind", "itemsKeyed", "milestoneMode", "milestoneCount"} {
		if _, ok := item[name]; ok {
			t.Errorf("empty %s was stored", name)
		}
	}
}

func TestOfferedModesSurviveSaveAndRead(t *testing.T) {
	for _, tc := range []struct {
		name, wantJSON string
		modes          []string
	}{
		{"legacy", "", nil},
		{"chapterOnly", "[]", []string{}},
		{"solve", `["solve"]`, []string{"solve"}},
		{"readSolveBook", `["read","solve","book"]`, []string{"read", "solve", "book"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			input, err := putCourseInput(&Course{OfferedModes: tc.modes}, "", true)
			if err != nil {
				t.Fatal(err)
			}
			var read Course
			if err := dynamodbattribute.UnmarshalMap(input.Item, &read); err != nil {
				t.Fatal(err)
			}
			body, err := json.Marshal(read)
			if err != nil {
				t.Fatal(err)
			}
			var fields map[string]json.RawMessage
			if err := json.Unmarshal(body, &fields); err != nil {
				t.Fatal(err)
			}
			if got := string(fields["offeredModes"]); got != tc.wantJSON {
				t.Errorf("offeredModes after storage = %q, want %q", got, tc.wantJSON)
			}
		})
	}
}

func TestItemsKeyedSurvivesSaveAndRead(t *testing.T) {
	for _, course := range []Course{
		{Type: Opening, Id: "dojo-opening", Name: "Dojo opening", ItemsKeyed: true},
		{Type: Member, Id: "memberA.course-1", Owner: "memberA", Name: "Mine", ItemsKeyed: true},
	} {
		t.Run(string(course.Type), func(t *testing.T) {
			item, err := dynamodbattribute.MarshalMap(&course)
			if err != nil {
				t.Fatal(err)
			}
			if v, ok := item["itemsKeyed"]; !ok || v.BOOL == nil || !*v.BOOL {
				t.Fatalf("stored itemsKeyed = %v, want true", item["itemsKeyed"])
			}
			var read Course
			if err := dynamodbattribute.UnmarshalMap(item, &read); err != nil {
				t.Fatal(err)
			}
			if !read.ItemsKeyed {
				t.Errorf("read itemsKeyed = false, want true")
			}
		})
	}
}

func TestScanAllCoursesInputExcludesMemberCourses(t *testing.T) {
	input := scanAllCoursesInput()

	if got := aws.StringValue(input.FilterExpression); got != "#type <> :member" {
		t.Errorf("filter = %q, want #type <> :member", got)
	}
	if got := aws.StringValue(input.ProjectionExpression); got != "#type, id, videoUrl, chapters" {
		t.Errorf("projection = %q", got)
	}
	if diff := cmp.Diff(map[string]string{"#type": "type"}, stringNames(input.ExpressionAttributeNames)); diff != "" {
		t.Errorf("names mismatch (-want +got):\n%s", diff)
	}
	if diff := cmp.Diff(map[string]string{":member": "MEMBER"}, stringValues(input.ExpressionAttributeValues)); diff != "" {
		t.Errorf("values mismatch (-want +got):\n%s", diff)
	}
	if input.IndexName != nil {
		t.Errorf("index = %q, want the base table, which holds videoUrl and chapters", aws.StringValue(input.IndexName))
	}
	if got := aws.StringValue(input.TableName); got != courseTable {
		t.Errorf("table = %q, want %q", got, courseTable)
	}
}

func TestEmptyNestedCourseListsRoundTripAsNil(t *testing.T) {
	c := Course{Chapters: []*Chapter{
		{Name: "Empty", Modules: []*CourseModule{}},
		{Name: "PGNs", Modules: []*CourseModule{{Id: "one", Pgns: []string{}}}},
	}}
	item, err := dynamodbattribute.MarshalMap(c)
	if err != nil {
		t.Fatal(err)
	}
	var got Course
	if err := dynamodbattribute.UnmarshalMap(item, &got); err != nil {
		t.Fatal(err)
	}
	want := Course{Chapters: []*Chapter{
		{Name: "Empty"},
		{Name: "PGNs", Modules: []*CourseModule{{Id: "one"}}},
	}}
	if diff := cmp.Diff(want, got); diff != "" {
		t.Errorf("course after storage (-want +got):\n%s", diff)
	}
}

// Exercise the three list paths through the AWS client without a socket or a table.
func TestListCoursesUsesSelectedSummaryIndex(t *testing.T) {
	for _, tc := range []struct{ name, override, index string }{
		{"normal", "", "CourseSummaryIndex"}, {"during backfill", "SummaryIndex", "SummaryIndex"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Setenv("courseSummaryIndex", tc.override)
			svc := dynamodb.New(session.Must(session.NewSession(&aws.Config{Region: aws.String("us-east-1"), Credentials: credentials.AnonymousCredentials})))
			var operations []string
			svc.Handlers.Send.Clear()
			svc.Handlers.Send.PushBack(func(r *request.Request) {
				var sent struct {
					IndexName                string
					ExpressionAttributeNames map[string]string
					ProjectionExpression     string
				}
				if err := json.NewDecoder(r.HTTPRequest.Body).Decode(&sent); err != nil {
					t.Fatal(err)
				}
				if sent.IndexName != tc.index {
					t.Errorf("%s requested %q, want %q", r.Operation.Name, sent.IndexName, tc.index)
				}
				if sent.ProjectionExpression != "" {
					t.Errorf("expected the index projection, got %q", sent.ProjectionExpression)
				}
				for _, name := range sent.ExpressionAttributeNames {
					if !slices.Contains([]string{"type", "owner", "status"}, name) {
						t.Errorf("filter uses an attribute unavailable on the legacy index: %s", name)
					}
				}
				operations = append(operations, r.Operation.Name)
				row := `{"type":{"S":"STUDY"},"id":{"S":"one"},"imageUrl":{"S":"old-image"}`
				if tc.index == "CourseSummaryIndex" {
					row += `,"coverUrl":{"S":"new-cover"},"kind":{"S":"tactics"},"milestoneCount":{"N":"3"}`
				}
				r.HTTPResponse = &http.Response{StatusCode: http.StatusOK, Header: http.Header{}, Body: io.NopCloser(strings.NewReader(`{"Items":[` + row + `}]}`))}
			})
			repo := &dynamoRepository{svc: svc}
			check := func(rows []Course, cursor string, err error) {
				t.Helper()
				if err != nil || len(rows) != 1 || cursor != "" {
					t.Fatalf("rows=%v cursor=%q err=%v", rows, cursor, err)
				}
				if rows[0].ImageUrl != "old-image" {
					t.Fatal("lost existing catalogue image")
				}
				if tc.override == "" {
					if rows[0].CoverURL != "new-cover" || rows[0].Kind != "tactics" || rows[0].MilestoneCount != 3 {
						t.Fatalf("missing new summary fields: %+v", rows[0])
					}
				} else if rows[0].CoverURL != "" || rows[0].Kind != "" || rows[0].MilestoneCount != 0 {
					t.Fatal("an unavailable legacy attribute acquired a value")
				}
			}
			check(repo.ListCourses("STUDY", "", true))
			check(repo.ScanCourses("", true))
			check(repo.ListMemberCourses("me", ""))
			if !slices.Equal(operations, []string{"Query", "Scan", "Query"}) {
				t.Errorf("operations: %v", operations)
			}
		})
	}
}
