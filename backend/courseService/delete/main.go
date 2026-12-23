package main

import (
	"context"

	"github.com/aws/aws-lambda-go/lambda"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/log"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

var repository database.CourseDeleter = database.DynamoDB

var deleteImage = database.S3.DeleteImage

func main() {
	lambda.Start(handler)
}

func handler(ctx context.Context, event api.Request) (api.Response, error) {
	log.SetRequestId(event.RequestContext.RequestID)
	log.Infof("Event: %#v", event)

	info := api.GetUserInfo(event)
	if info.Username == "" {
		return api.Failure(errors.New(403, "Invalid request: username is required", "")), nil
	}

	courseType := event.PathParameters["type"]
	id := event.PathParameters["id"]
	if courseType == "" || id == "" {
		return api.Failure(errors.New(400, "Invalid request: type and id are required", "")), nil
	}

	caller, err := repository.GetUser(info.Username)
	if err != nil {
		return api.Failure(err), nil
	}

	stored, err := database.GetCourseOrConfirmMissing(repository, courseType, id)
	var aerr *errors.Error
	if errors.As(err, &aerr) && aerr.Code == 404 {
		stored, err = nil, nil
	}
	if err != nil {
		return api.Failure(err), nil
	}

	ownerCondition, err := authorizeDelete(caller, courseType, stored)
	if err != nil {
		return api.Failure(err), nil
	}

	deleted, err := repository.DeleteCourse(courseType, id, ownerCondition)
	if err != nil {
		return api.Failure(err), nil
	}
	if key := database.ManagedCourseCoverKey(deleted); key != "" {
		if err := deleteImage(key); err != nil {
			log.Errorf("Could not remove course cover %s: %v", key, err)
		}
	}
	return api.Success(deleted), nil
}

// authorizeDelete returns the owner to check when deleting a MEMBER course. An
// admin deleting another member's course gets an empty owner condition. Other
// callers get the same 404 for missing courses and courses they do not own.
func authorizeDelete(caller *database.User, courseType string, stored *database.Course) (string, error) {
	switch {
	case courseType != string(database.Member):
		return "", errors.New(400, "Invalid request: only member courses can be deleted", "")
	case stored == nil:
		return "", database.CourseNotFound()
	case stored.Owner == caller.Username:
		return caller.Username, nil
	case caller.IsAdmin:
		return "", nil
	default:
		return "", database.CourseNotFound()
	}
}
