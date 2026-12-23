package main

import (
	"context"
	"testing"

	"github.com/aws/aws-lambda-go/events"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

type mockRepository struct {
	users map[string]*database.User
}

func (m *mockRepository) GetUser(username string) (*database.User, error) {
	user, ok := m.users[username]
	if !ok {
		return nil, errors.New(404, "Invalid request: user not found", "")
	}
	return user, nil
}

func (m *mockRepository) UpdateUser(username string, update *database.UserUpdate) (*database.User, error) {
	user := m.users[username]
	user.IsJuniorAdmin = *update.IsJuniorAdmin
	return user, nil
}

func TestHandler(t *testing.T) {
	tests := []struct {
		name       string
		caller     string
		target     string
		body       string
		wantStatus int
		wantMember bool
		wantJunior bool
	}{
		{name: "admin grants", caller: "admin", target: "member", body: `{"isJuniorAdmin":true}`, wantStatus: 200, wantMember: true, wantJunior: true},
		{name: "admin removes", caller: "admin", target: "junior", body: `{"isJuniorAdmin":false}`, wantStatus: 200},
		{name: "junior admin cannot grant", caller: "junior", target: "member", body: `{"isJuniorAdmin":true}`, wantStatus: 403, wantJunior: true},
		{name: "member cannot grant to self", caller: "member", target: "member", body: `{"isJuniorAdmin":true}`, wantStatus: 403, wantJunior: true},
		{name: "signed out", caller: "", target: "member", body: `{"isJuniorAdmin":true}`, wantStatus: 400, wantJunior: true},
		{name: "missing role", caller: "admin", target: "junior", body: `{}`, wantStatus: 400, wantJunior: true},
		{name: "invalid body", caller: "admin", target: "junior", body: `nope`, wantStatus: 400, wantJunior: true},
		{name: "unknown user", caller: "admin", target: "nobody", body: `{"isJuniorAdmin":true}`, wantStatus: 404, wantJunior: true},
	}

	original := repository
	defer func() { repository = original }()

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			mock := &mockRepository{users: map[string]*database.User{
				"admin":  {Username: "admin", IsAdmin: true},
				"junior": {Username: "junior", IsJuniorAdmin: true},
				"member": {Username: "member"},
			}}
			repository = mock

			resp, err := Handler(context.Background(), api.Request{
				Body:           tc.body,
				PathParameters: map[string]string{"username": tc.target},
				RequestContext: events.APIGatewayV2HTTPRequestContext{
					Authorizer: &events.APIGatewayV2HTTPRequestContextAuthorizerDescription{
						JWT: &events.APIGatewayV2HTTPRequestContextAuthorizerJWTDescription{
							Claims: map[string]string{"cognito:username": tc.caller},
						},
					},
				},
			})
			if err != nil {
				t.Fatalf("Handler() error: %v", err)
			}
			if resp.StatusCode != tc.wantStatus {
				t.Errorf("status = %d, want %d (body %s)", resp.StatusCode, tc.wantStatus, resp.Body)
			}
			if got := mock.users["member"].IsJuniorAdmin; got != tc.wantMember {
				t.Errorf("member IsJuniorAdmin = %t, want %t", got, tc.wantMember)
			}
			if got := mock.users["junior"].IsJuniorAdmin; got != tc.wantJunior {
				t.Errorf("junior IsJuniorAdmin = %t, want %t", got, tc.wantJunior)
			}
			if mock.users["member"].IsAdmin || mock.users["junior"].IsAdmin {
				t.Error("a user became a full admin")
			}
		})
	}
}
