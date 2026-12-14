package database

import (
	"encoding/json"
	"reflect"
	"testing"

	"github.com/aws/aws-sdk-go/service/dynamodb/dynamodbattribute"
)

func TestCourseAboutDynamoRoundTrip(t *testing.T) {
	about := CourseAbout{
		{Key: "introduction", Text: "Find the plan."},
		{Key: "references", Hidden: true, References: []CourseReference{{Label: "Workbook"}}},
		{Key: "steps", Steps: []string{"Calculate first."}},
	}
	row, err := dynamodbattribute.MarshalMap(Course{About: &about})
	if err != nil {
		t.Fatal(err)
	}
	if len(row["about"].L) != len(about) {
		t.Fatal("About was not stored as a list")
	}
	var next Course
	if err := dynamodbattribute.UnmarshalMap(row, &next); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(next.About, &about) {
		t.Fatalf("got %v, want %v", next.About, about)
	}
}

func TestCourseAboutRequiresAList(t *testing.T) {
	var course Course
	if err := json.Unmarshal([]byte(`{"about":{"steps":["Calculate first."]}}`), &course); err == nil {
		t.Fatal("accepted a JSON object in place of the ordered list")
	}
}
