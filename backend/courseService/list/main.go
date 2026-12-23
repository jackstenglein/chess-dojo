package main

import (
	"context"
	"os"
	"strings"

	"github.com/aws/aws-lambda-go/lambda"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/log"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

var repository interface {
	database.CourseLister
	database.UserGetter
} = database.DynamoDB

var stage = os.Getenv("stage")

type ListCoursesResponse struct {
	Courses          []database.Course `json:"courses"`
	LastEvaluatedKey string            `json:"lastEvaluatedKey,omitempty"`
}

func main() {
	if stage == "prod" {
		log.SetLevel(log.InfoLevel)
	}
	lambda.Start(handler)
}

func handler(ctx context.Context, event api.Request) (api.Response, error) {
	log.SetRequestId(event.RequestContext.RequestID)
	log.Infof("Event: %#v", event)

	var username string
	isAdmin := false
	if !strings.Contains(event.RawPath, "public/") {
		username = api.GetUserInfo(event).Username
		if username != "" {
			if user, err := repository.GetUser(username); err == nil && user.IsAdmin {
				isAdmin = true
			}
		}
	}
	publishedOnly := !isAdmin

	startKey := event.QueryStringParameters["startKey"]
	courseType := event.PathParameters["type"]

	var courses []database.Course
	var lastKey string
	var err error

	switch courseType {
	case string(database.Member):
		var owner string
		if owner, err = memberListOwner(username, isAdmin, event.QueryStringParameters["owner"]); err == nil {
			courses, lastKey, err = repository.ListMemberCourses(owner, startKey)
		}
	case "":
		courses, lastKey, err = repository.ScanCourses(startKey, publishedOnly)
	default:
		courses, lastKey, err = repository.ListCourses(courseType, startKey, publishedOnly)
	}

	if err != nil {
		return api.Failure(err), nil
	}

	return api.Success(&ListCoursesResponse{
		Courses:          courses,
		LastEvaluatedKey: lastKey,
	}), nil
}

// memberListOwner selects whose courses GET /courses/MEMBER lists. Only an
// admin may specify another owner.
func memberListOwner(username string, isAdmin bool, ownerParam string) (string, error) {
	if username == "" {
		return "", errors.New(403, "Invalid request: username is required", "")
	}
	if isAdmin && ownerParam != "" {
		return ownerParam, nil
	}
	return username, nil
}
