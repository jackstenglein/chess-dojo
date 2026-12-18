package database

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/aws/aws-sdk-go/aws"
	"github.com/aws/aws-sdk-go/aws/credentials"
	"github.com/aws/aws-sdk-go/aws/session"
	"github.com/aws/aws-sdk-go/service/dynamodb"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
)

// laggingCourseTable handles PutItem and GetItem locally. It simulates
// replication lag by returning new rows only for strongly consistent reads.
func laggingCourseTable(t *testing.T) *dynamoRepository {
	t.Helper()
	rows := map[string]json.RawMessage{}
	rowKey := func(key map[string]wireValue) string { return key["type"].S + "/" + key["id"].S }
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			Item           map[string]json.RawMessage
			Key            map[string]wireValue
			ConsistentRead bool
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Error(err)
		}
		response := map[string]any{}
		switch target := r.Header.Get("X-Amz-Target"); target {
		case "DynamoDB_20120810.PutItem":
			key := map[string]wireValue{}
			for _, name := range []string{"type", "id"} {
				var value wireValue
				if err := json.Unmarshal(request.Item[name], &value); err != nil {
					t.Error(err)
				}
				key[name] = value
			}
			item, err := json.Marshal(request.Item)
			if err != nil {
				t.Error(err)
			}
			rows[rowKey(key)] = item
		case "DynamoDB_20120810.GetItem":
			if row, ok := rows[rowKey(request.Key)]; ok && request.ConsistentRead {
				response["Item"] = row
			}
		default:
			t.Errorf("unexpected request %q", target)
			http.Error(w, "unexpected", http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/x-amz-json-1.0")
		if err := json.NewEncoder(w).Encode(response); err != nil {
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
	return &dynamoRepository{svc: dynamodb.New(sess)}
}

// If a save includes a base revision but the read misses a new course, the
// handler reports "This course no longer exists."
func TestGetCourseForWriteFindsACourseJustCreated(t *testing.T) {
	repo := laggingCourseTable(t)
	course := revisionFixture()
	course.Revision = CourseRevision("", course)
	if err := repo.SetCourse(course, ""); err != nil {
		t.Fatal(err)
	}

	got, err := repo.GetCourseForWrite(string(course.Type), course.Id)

	var aerr *errors.Error
	if errors.As(err, &aerr) && aerr.Code == 404 {
		t.Fatalf("the read missed the course saved just before: %v", err)
	}
	if err != nil {
		t.Fatal(err)
	}
	if got.Revision != course.Revision {
		t.Errorf("revision = %q, want %q", got.Revision, course.Revision)
	}
}
