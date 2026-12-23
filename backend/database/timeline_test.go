package database

import (
	"encoding/json"
	"testing"

	"github.com/aws/aws-sdk-go/service/dynamodb/dynamodbattribute"
)

func TestTimelineEntryRetainsUndoneMarkWithoutItems(t *testing.T) {
	var posted TimelineEntry
	if err := json.Unmarshal([]byte(`{"studyInfo":{"items":[],"lastMark":"undone"}}`), &posted); err != nil {
		t.Fatal(err)
	}
	row, err := dynamodbattribute.MarshalMap(posted)
	if err != nil {
		t.Fatal(err)
	}
	var restored TimelineEntry
	if err := dynamodbattribute.UnmarshalMap(row, &restored); err != nil {
		t.Fatal(err)
	}
	info, err := json.Marshal(restored.StudyInfo)
	if err != nil {
		t.Fatal(err)
	}
	var marker struct {
		LastMark string              `json:"lastMark"`
		Items    []TimelineStudyItem `json:"items"`
	}
	if err := json.Unmarshal(info, &marker); err != nil {
		t.Fatal(err)
	}
	if marker.LastMark != "undone" || len(marker.Items) != 0 {
		t.Errorf("stored studyInfo = %s, want the undone marker", info)
	}
}
