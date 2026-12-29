package main

import (
	"context"

	"github.com/aws/aws-lambda-go/lambda"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/log"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

type roleLister interface {
	GetUser(username string) (*database.User, error)
	ListUserRoles() ([]database.UserRoles, error)
}

var repository roleLister = database.DynamoDB

type listRolesResponse struct {
	// Every user who has at least one role.
	Users []database.UserRoles `json:"users"`
}

func main() {
	lambda.Start(Handler)
}

// Handler returns every user who has a role. Only full admins can call it.
func Handler(ctx context.Context, event api.Request) (api.Response, error) {
	log.SetRequestId(event.RequestContext.RequestID)
	log.Infof("Event: %#v", event)

	info := api.GetUserInfo(event)
	if info.Username == "" {
		return api.Failure(errors.New(400, "Invalid request: username is required", "")), nil
	}

	caller, err := repository.GetUser(info.Username)
	if err != nil {
		return api.Failure(err), nil
	}
	if !caller.IsAdmin {
		return api.Failure(errors.New(403, "Forbidden", "")), nil
	}

	users, err := repository.ListUserRoles()
	if err != nil {
		return api.Failure(err), nil
	}
	return api.Success(&listRolesResponse{Users: users}), nil
}
