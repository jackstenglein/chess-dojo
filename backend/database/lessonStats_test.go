package database

import (
	"testing"

	"github.com/aws/aws-sdk-go/service/dynamodb"
	"github.com/google/go-cmp/cmp"
)

const reportId = "3f0f3c0e-9d1c-4b52-8a55-0d6f0f6a4b11"

func TestLessonReportCounters(t *testing.T) {
	right := &LessonAnswer{Move: "e2e4", Kind: "right"}
	for name, tc := range map[string]struct {
		turn LessonTurn
		want []string
	}{
		"FirstTryRight": {LessonTurn{Answer: right}, []string{"asked", "first:e2e4:right", "solved"}},
		"FirstTryAccepted": {
			LessonTurn{Answer: &LessonAnswer{Move: "d2d4", Kind: "accepted"}},
			[]string{"asked", "first:d2d4:accepted", "solved"},
		},
		"Retries": {
			LessonTurn{Wrong: []string{"d2d4", "c2c4"}, Answer: right, Hint: "user", SolutionShown: true},
			[]string{"asked", "first:d2d4:wrong", "retry:c2c4:wrong", "retry:e2e4:right", "solved", "hint:user", "solutionShown"},
		},
		"LeftAfterAWrongMove": {
			LessonTurn{Wrong: []string{"d2d4"}, Hint: "auto"},
			[]string{"asked", "first:d2d4:wrong", "abandoned", "hint:auto"},
		},
		"LeftWithoutAMove": {LessonTurn{}, []string{"asked", "abandoned"}},
	} {
		t.Run(name, func(t *testing.T) {
			report := &LessonReport{Item: "m1/0", Turn: &tc.turn}
			rows := report.Counters()
			if len(rows) != 1 {
				t.Fatalf("got %d rows, want 1", len(rows))
			}
			if diff := cmp.Diff(tc.want, rows[0].Names); diff != "" {
				t.Errorf("counters mismatch (-want +got):\n%s", diff)
			}
		})
	}
}

func TestLessonReportRows(t *testing.T) {
	at := func(item, path string) string {
		return (&LessonReport{Item: item, Turn: &LessonTurn{Path: path}}).Counters()[0].Step
	}
	keys := map[string]bool{}
	for _, item := range []string{"m1/0", "m1/1"} {
		for _, path := range []string{"", "e2e4 e7e5", "d2d4 d7d5"} {
			keys[at(item, path)] = true
		}
		rows := (&LessonReport{Item: item, Completed: true}).Counters()
		if len(rows) != 1 || rows[0].Path != nil || !cmp.Equal(rows[0].Names, []string{"completed"}) {
			t.Fatalf("completion rows = %+v", rows)
		}
		keys[rows[0].Step] = true
	}
	if len(keys) != 8 {
		t.Errorf("got %d distinct rows, want one per question and lesson: %v", len(keys), keys)
	}
	if at("m1/0", "e2e4 e7e5") != at("m1/0", "e2e4 e7e5") {
		t.Error("the same question has two rows")
	}
}

func TestLessonStatsInput(t *testing.T) {
	report := &LessonReport{
		Id:        reportId,
		Item:      "m1/0",
		Turn:      &LessonTurn{Path: "e2e4 e7e5", Answer: &LessonAnswer{Move: "g1f3", Kind: "right"}},
		Completed: true,
	}
	input := lessonStatsInput("STUDY", "morphy", report)
	if err := input.Validate(); err != nil {
		t.Fatal(err)
	}
	if *input.ClientRequestToken != reportId || len(input.TransactItems) != 2 {
		t.Fatalf("token = %q with %d updates", *input.ClientRequestToken, len(input.TransactItems))
	}

	question, lesson := input.TransactItems[0].Update, input.TransactItems[1].Update
	if got, want := *question.UpdateExpression, "SET #item = :item, #path = :path ADD #n0 :one, #n1 :one, #n2 :one"; got != want {
		t.Errorf("question update = %q, want %q", got, want)
	}
	if got, want := *lesson.UpdateExpression, "SET #item = :item ADD #n0 :one"; got != want {
		t.Errorf("lesson update = %q, want %q", got, want)
	}
	if got := *question.ExpressionAttributeNames["#n1"]; got != "first:g1f3:right" {
		t.Errorf("move counter = %q", got)
	}
	for _, update := range []*dynamodb.Update{question, lesson} {
		if *update.TableName != lessonStatsTable || *update.Key["courseKey"].S != "STUDY/morphy" {
			t.Errorf("wrong table or key: %v", update)
		}
		if *update.ExpressionAttributeValues[":one"].N != "1" {
			t.Errorf("a report must add exactly 1: %v", update)
		}
		for _, value := range update.ExpressionAttributeValues {
			if value.S != nil && *value.S == reportId {
				t.Error("the table must not store the report id")
			}
		}
	}
}

func TestIsTransactionConflict(t *testing.T) {
	canceled := func(code string) error {
		return &dynamodb.TransactionCanceledException{
			CancellationReasons: []*dynamodb.CancellationReason{{Code: new("None")}, {Code: new(code)}},
		}
	}
	if !isTransactionConflict(canceled("TransactionConflict")) {
		t.Error("a conflict should be retried")
	}
	if isTransactionConflict(canceled("ValidationError")) || isTransactionConflict(nil) {
		t.Error("only a conflict should be retried")
	}
}
