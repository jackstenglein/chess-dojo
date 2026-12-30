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

// putRolesRequest has the roles to grant (true) or remove (false). Roles that are left out
// are not changed, but there must be at least one.
type putRolesRequest struct {
	IsJuniorAdmin     *bool `json:"isJuniorAdmin"`
	IsCalendarAdmin   *bool `json:"isCalendarAdmin"`
	IsTournamentAdmin *bool `json:"isTournamentAdmin"`
	IsCoach           *bool `json:"isCoach"`
	IsBetaTester      *bool `json:"isBetaTester"`
}

// Handler sets the roles of the user in the path. Only full admins can call it, so nobody
// else can pass their role on. Full admin access cannot be granted or removed here.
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
	if req == (putRolesRequest{}) {
		return api.Failure(errors.New(400, "Invalid request: at least one role is required", "")), nil
	}

	// Updating a user that does not exist would create a partial record.
	if _, err := repository.GetUser(targetUsername); err != nil {
		return api.Failure(err), nil
	}

	user, err := repository.UpdateUser(targetUsername, &database.UserUpdate{
		IsJuniorAdmin:     req.IsJuniorAdmin,
		IsCalendarAdmin:   req.IsCalendarAdmin,
		IsTournamentAdmin: req.IsTournamentAdmin,
		IsCoach:           req.IsCoach,
		IsBetaTester:      req.IsBetaTester,
	})
	if err != nil {
		return api.Failure(err), nil
	}
	log.Infof("%s changed the roles of %s: %s", info.Username, targetUsername, event.Body)

	return api.Success(user), nil
}
