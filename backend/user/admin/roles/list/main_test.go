package main

import (
	"context"
	"strings"
	"testing"

	"github.com/aws/aws-lambda-go/events"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

type mockRepository struct {
	listed bool
}

func (m *mockRepository) GetUser(username string) (*database.User, error) {
	return &database.User{
		Username:      username,
		IsAdmin:       username == "admin",
		IsJuniorAdmin: username == "junior",
	}, nil
}

func (m *mockRepository) ListUserRoles() ([]database.UserRoles, error) {
	m.listed = true
	return []database.UserRoles{{Username: "coach", IsCoach: true}}, nil
}

func TestHandler(t *testing.T) {
	original := repository
	defer func() { repository = original }()

	for caller, wantStatus := range map[string]int{"admin": 200, "junior": 403, "member": 403, "": 400} {
		t.Run("caller "+caller, func(t *testing.T) {
			mock := &mockRepository{}
			repository = mock
			resp, err := Handler(context.Background(), api.Request{
				RequestContext: events.APIGatewayV2HTTPRequestContext{
					Authorizer: &events.APIGatewayV2HTTPRequestContextAuthorizerDescription{
						JWT: &events.APIGatewayV2HTTPRequestContextAuthorizerJWTDescription{
							Claims: map[string]string{"cognito:username": caller},
						},
					},
				},
			})
			if err != nil {
				t.Fatalf("Handler() error: %v", err)
			}
			if resp.StatusCode != wantStatus {
				t.Errorf("status = %d, want %d", resp.StatusCode, wantStatus)
			}
			if allowed := wantStatus == 200; mock.listed != allowed || strings.Contains(resp.Body, "coach") != allowed {
				t.Errorf("listed = %t, body = %s", mock.listed, resp.Body)
			}
		})
	}
}
