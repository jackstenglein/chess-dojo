package database

import (
	"crypto/sha256"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go/aws"
	"github.com/aws/aws-sdk-go/service/dynamodb"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
)

var lessonStatsTable = stage + "-lesson-stats"

// LessonReport mirrors lessonStatsApi.ts. Keep reader identifiers out of the report.
type LessonReport struct {
	// DynamoDB uses this UUID to deduplicate retries without storing it in the table.
	Id string `json:"id"`

	// The ID of the course item, which survives moves within the course.
	Item string `json:"item"`

	// The question the reader answered or left, if any.
	Turn *LessonTurn `json:"turn"`

	// Whether the reader played the lesson to its end.
	Completed bool `json:"completed"`
}

// LessonTurn records the reader's attempts at one position.
type LessonTurn struct {
	// The moves before the question in UCI, separated by spaces.
	Path string `json:"path"`

	// Distinct wrong moves in UCI, in the order played.
	Wrong []string `json:"wrong"`

	// The move that ended the question. Nil if the reader left it open.
	Answer *LessonAnswer `json:"answer"`

	// How the hint first became visible: "user", "auto" or empty.
	Hint string `json:"hint"`

	SolutionShown bool `json:"solutionShown"`
}

type LessonAnswer struct {
	Move string `json:"move"`

	// "right" for the main line, "accepted" for an alternative.
	Kind string `json:"kind"`
}

// LessonCounters names the counters to increment in one DynamoDB row.
type LessonCounters struct {
	// The row's sort key.
	Step string

	// The moves before the question. Nil in the row for the whole lesson.
	Path *string

	Names []string
}

// Counters returns the counters for the report's question and for the lesson.
// Every report adds exactly 1, so a client cannot choose an amount.
func (r *LessonReport) Counters() []LessonCounters {
	var rows []LessonCounters
	if turn := r.Turn; turn != nil {
		names := []string{"asked"}
		try := "first"
		count := func(move, outcome string) {
			names = append(names, try+":"+move+":"+outcome)
			try = "retry"
		}
		for _, move := range turn.Wrong {
			count(move, "wrong")
		}
		if turn.Answer != nil {
			count(turn.Answer.Move, turn.Answer.Kind)
			names = append(names, "solved")
		} else {
			names = append(names, "abandoned")
		}
		if turn.Hint != "" {
			names = append(names, "hint:"+turn.Hint)
		}
		if turn.SolutionShown {
			names = append(names, "solutionShown")
		}
		// A long path would exceed the 1024 bytes of a sort key.
		sum := sha256.Sum256([]byte(turn.Path))
		rows = append(rows, LessonCounters{
			Step:  fmt.Sprintf("%s#%x", r.Item, sum[:16]),
			Path:  &turn.Path,
			Names: names,
		})
	}
	if r.Completed {
		rows = append(rows, LessonCounters{Step: r.Item + "#lesson", Names: []string{"completed"}})
	}
	return rows
}

type LessonReportRecorder interface {
	// RecordLessonReport adds the report to the lesson's counters. Repeating a
	// report within ten minutes changes nothing.
	RecordLessonReport(courseType, id string, report *LessonReport) error
}

func (repo *dynamoRepository) RecordLessonReport(courseType, id string, report *LessonReport) error {
	input := lessonStatsInput(courseType, id, report)
	var err error
	// Readers on the same question can conflict. The token makes a retry safe.
	for attempt := range 3 {
		time.Sleep(time.Duration(attempt) * 50 * time.Millisecond)
		if _, err = repo.svc.TransactWriteItems(input); !isTransactionConflict(err) {
			break
		}
	}
	if mismatch, ok := err.(*dynamodb.IdempotentParameterMismatchException); ok {
		return errors.Wrap(409, "Invalid request: this report id was used for another report", "", mismatch)
	}
	return errors.Wrap(500, "Temporary server error", "Failed Dynamo TransactWriteItems for lesson stats", err)
}

func isTransactionConflict(err error) bool {
	canceled, ok := err.(*dynamodb.TransactionCanceledException)
	return ok && slices.ContainsFunc(canceled.CancellationReasons, func(reason *dynamodb.CancellationReason) bool {
		return aws.StringValue(reason.Code) == "TransactionConflict"
	})
}

func lessonStatsInput(courseType, id string, report *LessonReport) *dynamodb.TransactWriteItemsInput {
	input := &dynamodb.TransactWriteItemsInput{ClientRequestToken: new(report.Id)}
	for _, row := range report.Counters() {
		names := map[string]*string{"#item": new("item")}
		values := map[string]*dynamodb.AttributeValue{
			":item": {S: new(report.Item)},
			":one":  {N: new("1")},
		}
		set := "SET #item = :item"
		if row.Path != nil {
			names["#path"] = new("path")
			values[":path"] = &dynamodb.AttributeValue{S: row.Path}
			set += ", #path = :path"
		}
		add := make([]string, len(row.Names))
		for i, name := range row.Names {
			alias := fmt.Sprintf("#n%d", i)
			names[alias] = new(name)
			add[i] = alias + " :one"
		}
		input.TransactItems = append(input.TransactItems, &dynamodb.TransactWriteItem{
			Update: &dynamodb.Update{
				TableName: new(lessonStatsTable),
				Key: map[string]*dynamodb.AttributeValue{
					"courseKey": {S: new(courseType + "/" + id)},
					"stepKey":   {S: new(row.Step)},
				},
				UpdateExpression:          new(set + " ADD " + strings.Join(add, ", ")),
				ExpressionAttributeNames:  names,
				ExpressionAttributeValues: values,
			},
		})
	}
	return input
}
