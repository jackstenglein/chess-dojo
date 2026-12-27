package database

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/aws/aws-sdk-go/aws"
	"github.com/aws/aws-sdk-go/aws/credentials"
	"github.com/aws/aws-sdk-go/aws/session"
	"github.com/aws/aws-sdk-go/service/dynamodb"
	"github.com/google/go-cmp/cmp"
)

type wireValue struct {
	S string `json:"S"`
}

type wireScan struct {
	FilterExpression          string
	ExpressionAttributeNames  map[string]string
	ExpressionAttributeValues map[string]wireValue
	ExclusiveStartKey         map[string]wireValue
}

// keeps evaluates filters of the form `#name <> :value`. It fails the test on
// unsupported filters.
func (s wireScan) keeps(t *testing.T, item map[string]wireValue) bool {
	t.Helper()
	if s.FilterExpression == "" {
		return true
	}
	name, value, ok := strings.Cut(s.FilterExpression, " <> ")
	if !ok || strings.ContainsAny(value, " ()") {
		t.Fatalf("the fake cannot evaluate filter %q", s.FilterExpression)
	}
	return item[s.ExpressionAttributeNames[name]].S != s.ExpressionAttributeValues[value].S
}

// fakeCourseTable handles Scan requests locally. Like DynamoDB, it filters
// after pagination. Each page starts with up to two items.
func fakeCourseTable(t *testing.T, items []map[string]wireValue) (*dynamoRepository, *[]wireScan) {
	t.Helper()
	var scans []wireScan
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if target := r.Header.Get("X-Amz-Target"); target != "DynamoDB_20120810.Scan" {
			t.Errorf("unexpected request %q", target)
			http.Error(w, "unexpected", http.StatusBadRequest)
			return
		}
		var scan wireScan
		if err := json.NewDecoder(r.Body).Decode(&scan); err != nil {
			t.Error(err)
		}
		scans = append(scans, scan)

		start := 0
		if scan.ExclusiveStartKey != nil {
			for i, item := range items {
				if item["id"] == scan.ExclusiveStartKey["id"] {
					start = i + 1
				}
			}
		}
		end := min(start+2, len(items))
		page := []map[string]wireValue{}
		for _, item := range items[start:end] {
			if scan.keeps(t, item) {
				page = append(page, item)
			}
		}
		resp := map[string]any{"Items": page}
		if end < len(items) {
			resp["LastEvaluatedKey"] = map[string]wireValue{"type": items[end-1]["type"], "id": items[end-1]["id"]}
		}
		w.Header().Set("Content-Type", "application/x-amz-json-1.0")
		if err := json.NewEncoder(w).Encode(resp); err != nil {
			t.Error(err)
		}
	}))
	t.Cleanup(srv.Close)

	sess := session.Must(session.NewSession(&aws.Config{
		Endpoint:    aws.String(srv.URL),
		Region:      aws.String("us-east-1"),
		Credentials: credentials.NewStaticCredentials("test", "test", ""),
		MaxRetries:  aws.Int(0),
	}))
	return &dynamoRepository{svc: dynamodb.New(sess)}, &scans
}

// ScanAllCourses must exclude member courses on every page because the video
// index is public.
func TestScanAllCoursesReturnsNoMemberCourse(t *testing.T) {
	item := func(courseType, id string) map[string]wireValue {
		return map[string]wireValue{"type": {S: courseType}, "id": {S: id}}
	}
	repo, scans := fakeCourseTable(t, []map[string]wireValue{
		item("OPENING", "dojo-1"),
		item("MEMBER", "memberA.draft-001"),
		item("MEMBER", "memberA.published-1"),
		item("ENDGAME", "dojo-2"),
		item("MEMBER", "memberB.draft-001"),
	})

	courses, err := repo.ScanAllCourses()
	if err != nil {
		t.Fatal(err)
	}

	var got []string
	for _, c := range courses {
		got = append(got, string(c.Type)+"/"+c.Id)
	}
	if diff := cmp.Diff([]string{"OPENING/dojo-1", "ENDGAME/dojo-2"}, got); diff != "" {
		t.Errorf("courses mismatch (-want +got):\n%s", diff)
	}
	if len(*scans) != 3 {
		t.Errorf("scans = %d, want 3 pages read", len(*scans))
	}
}
