package main

import (
	"context"
	"encoding/json"

	"github.com/aws/aws-lambda-go/lambda"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/log"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

type roleRepository interface {
	GetUser(username string) (*database.User, error)
	UpdateUser(username string, update *database.UserUpdate) (*database.User, error)
}

var repository roleRepository = database.DynamoDB

func main() {
	lambda.Start(Handler)
}

type putRolesRequest struct {
	// Whether the user should be a junior admin. Required.
	IsJuniorAdmin *bool `json:"isJuniorAdmin"`
}

// Handler sets the roles of the user in the path. Only full admins can call it, so junior
// admins cannot pass their role on. Full admin access cannot be granted here.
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

	targetUsername := event.PathParameters["username"]
	if targetUsername == "" {
		return api.Failure(errors.New(400, "Invalid request: username path parameter is required", "")), nil
	}

	var req putRolesRequest
	if err := json.Unmarshal([]byte(event.Body), &req); err != nil {
		return api.Failure(errors.Wrap(400, "Invalid request: unable to unmarshal request body", "", err)), nil
	}
	if req.IsJuniorAdmin == nil {
		return api.Failure(errors.New(400, "Invalid request: isJuniorAdmin is required", "")), nil
	}

	// Updating a user that does not exist would create a partial record.
	if _, err := repository.GetUser(targetUsername); err != nil {
		return api.Failure(err), nil
	}

	user, err := repository.UpdateUser(targetUsername, &database.UserUpdate{IsJuniorAdmin: req.IsJuniorAdmin})
	if err != nil {
		return api.Failure(err), nil
	}
	log.Infof("%s set isJuniorAdmin to %t for %s", info.Username, *req.IsJuniorAdmin, targetUsername)

	return api.Success(user), nil
}
