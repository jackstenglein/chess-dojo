// Package main collects lesson statistics without storing reader identities.
package main

import (
	"context"
	"encoding/json"
	"io"
	"regexp"
	"slices"
	"strings"

	"github.com/aws/aws-lambda-go/lambda"
	"github.com/google/uuid"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/log"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/courseService/internal/access"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

// Match the limits in the frontend's lessonStats.ts.
const (
	maxWrongMoves = 10
	maxPathMoves  = 600
)

const (
	maxBodyBytes = 8 << 10

	// The sort key holds the item, a separator and 32 hex digits in 1024 bytes.
	maxItemBytes = 900
)

var uciMove = regexp.MustCompile(`^[a-h][1-8][a-h][1-8][qrbn]?$`)

var repository interface {
	database.ConsistentCourseGetter
	database.LessonReportRecorder
} = database.DynamoDB

func main() {
	lambda.Start(handler)
}

// Never log the event here. It names the reader next to their moves.
func handler(ctx context.Context, event api.Request) (api.Response, error) {
	log.SetRequestId(event.RequestContext.RequestID)
	if err := record(event); err != nil {
		return api.Failure(err), nil
	}
	return api.Success(map[string]bool{"recorded": true}), nil
}

func record(event api.Request) error {
	courseType, id := event.PathParameters["type"], event.PathParameters["id"]
	if courseType == "" || id == "" {
		return invalid("type and id are required")
	}
	username := api.GetUserInfo(event).Username
	if username == "" {
		return errors.New(401, "Invalid request: sign in to report a lesson", "")
	}
	report, err := parseReport(event.Body)
	if err != nil {
		return err
	}

	course, err := readCourse(username, courseType, id)
	if err != nil {
		return err
	}
	game, ok := findLesson(course, report.Item)
	if !ok {
		return errors.New(404, "Invalid request: lesson not found", "")
	}
	if report.Turn != nil && !game.asks(report.Turn) {
		return invalid("the lesson has no such question")
	}
	return repository.RecordLessonReport(courseType, id, report)
}

func readCourse(username, courseType, id string) (*database.Course, error) {
	course, err := database.GetCourseOrConfirmMissing(repository, courseType, id)
	var aerr *errors.Error
	if errors.As(err, &aerr) && aerr.Code == 404 {
		return nil, database.CourseNotFound()
	}
	if err != nil {
		return nil, err
	}
	caller, err := repository.GetUser(username)
	if err != nil {
		return nil, err
	}
	return course, access.CheckCourseRead(caller, course)
}

// Keep the report body out of validation errors.
func parseReport(body string) (*database.LessonReport, error) {
	if len(body) > maxBodyBytes {
		return nil, errors.New(413, "Invalid request: the report is too large", "")
	}
	decoder := json.NewDecoder(strings.NewReader(body))
	decoder.DisallowUnknownFields()
	var report database.LessonReport
	if err := decoder.Decode(&report); err != nil {
		return nil, invalid("the body must be one lesson report")
	}
	if _, err := decoder.Token(); err != io.EOF {
		return nil, invalid("the body must be one lesson report")
	}
	if _, err := uuid.Parse(report.Id); err != nil || len(report.Id) != 36 {
		return nil, invalid("id must be a UUID")
	}
	if report.Item == "" || len(report.Item) > maxItemBytes {
		return nil, invalid("item is missing or too long")
	}
	if report.Turn == nil && !report.Completed {
		return nil, invalid("the report is empty")
	}
	if report.Turn != nil && !validTurn(report.Turn) {
		return nil, invalid("turn is not valid")
	}
	return &report, nil
}

func pathMoves(turn *database.LessonTurn) []string {
	if turn.Path == "" {
		return nil
	}
	return strings.Split(turn.Path, " ")
}

func validTurn(turn *database.LessonTurn) bool {
	path := pathMoves(turn)
	if len(path) > maxPathMoves || len(turn.Wrong) > maxWrongMoves {
		return false
	}
	played := slices.Clone(turn.Wrong)
	if answer := turn.Answer; answer != nil {
		if answer.Kind != "right" && answer.Kind != "accepted" {
			return false
		}
		played = append(played, answer.Move)
	}
	for _, move := range slices.Concat(path, played) {
		if !uciMove.MatchString(move) {
			return false
		}
	}
	// A question counts each move once.
	count := len(played)
	slices.Sort(played)
	if len(slices.Compact(played)) != count {
		return false
	}
	return turn.Hint == "" || turn.Hint == "user" || turn.Hint == "auto"
}

func invalid(problem string) error {
	return errors.New(400, "Invalid request: "+problem, "")
}
