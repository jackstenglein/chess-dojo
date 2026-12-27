package main

import (
	"context"
	"strings"

	"github.com/aws/aws-lambda-go/lambda"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/log"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
	payment "github.com/jackstenglein/chess-dojo-scheduler/backend/paymentService"
	"github.com/stripe/stripe-go/v81"
)

var repository database.ConsistentCourseGetter = database.DynamoDB

type GetCourseResponse struct {
	// The requested course.
	Course *database.Course `json:"course"`

	// Whether the user is blocked from viewing this course (due to missing purchases).
	// If true, the course's chapters attribute will be nil.
	IsBlocked bool `json:"isBlocked"`
}

func main() {
	lambda.Start(handler)
}

func handler(ctx context.Context, event api.Request) (api.Response, error) {
	log.SetRequestId(event.RequestContext.RequestID)
	log.Infof("Event: %#v", event)

	courseType := event.PathParameters["type"]
	id := event.PathParameters["id"]
	if courseType == "" || id == "" {
		return api.Failure(errors.New(400, "Invalid request: type and id are required", "")), nil
	}

	course, err := database.GetCourseOrConfirmMissing(repository, courseType, id)
	var aerr *errors.Error
	if courseType == string(database.Member) && errors.As(err, &aerr) && aerr.Code == 404 {
		return api.Failure(database.CourseNotFound()), nil
	}
	if err != nil {
		return api.Failure(err), nil
	}

	info := api.GetUserInfo(event)
	if course.Type == database.Member {
		return getMemberCourse(info, course)
	}

	if info.Username == "" {
		if !course.IsPublished() {
			return api.Failure(errors.New(404, "Invalid request: course not found", "")), nil
		}
		return checkAnonymousAccess(event, course)
	}

	caller, err := repository.GetUser(info.Username)
	if err != nil {
		return api.Failure(err), nil
	}

	if caller.IsAdmin {
		return accessGranted(course)
	}

	if !course.IsPublished() {
		return api.Failure(errors.New(404, "Invalid request: course not found", "")), nil
	}

	// The caller must subscribe to access the course
	if !course.AvailableForFreeUsers && caller.SubscriptionStatus != database.SubscriptionStatus_Subscribed {
		return accessDenied(course)
	}

	if caller.SubscriptionStatus == database.SubscriptionStatus_Subscribed && course.IncludedWithSubscription {
		return accessGranted(course)
	}

	if caller.PurchasedCourses[course.Id] {
		return accessGranted(course)
	}

	return accessDenied(course)
}

func getMemberCourse(info *api.UserInfo, course *database.Course) (api.Response, error) {
	var caller *database.User
	if info.Username != "" {
		var err error
		if caller, err = repository.GetUser(info.Username); err != nil {
			return api.Failure(err), nil
		}
	}
	if err := memberReadAccess(caller, course); err != nil {
		return api.Failure(err), nil
	}
	return accessGranted(course)
}

// memberReadAccess checks who can read a MEMBER course. A nil caller is
// anonymous. Owners can still read and export their courses after their
// subscription ends.
func memberReadAccess(caller *database.User, course *database.Course) error {
	switch {
	case caller == nil:
		return database.CourseNotFound()
	case caller.IsAdmin, caller.Username == course.Owner:
		return nil
	case caller.IsSubscribed() && course.Status == database.CourseStatusPublished:
		return nil
	}
	return database.CourseNotFound()
}

func checkAnonymousAccess(event api.Request, course *database.Course) (api.Response, error) {
	checkoutId := event.QueryStringParameters["checkoutId"]
	if checkoutId == "" {
		return accessDenied(course)
	}

	checkoutSession, err := payment.GetCheckoutSession(checkoutId)
	if err != nil {
		log.Error("GetCheckoutSession err: ", err)
		return accessDenied(course)
	}

	if checkoutSession.PaymentStatus != stripe.CheckoutSessionPaymentStatusPaid {
		return accessDenied(course)
	}

	courseIds := strings.SplitSeq(checkoutSession.Metadata["courseIds"], ",")
	for id := range courseIds {
		if id == course.Id {
			return accessGranted(course)
		}
	}
	return accessDenied(course)
}

func accessGranted(course *database.Course) (api.Response, error) {
	return api.Success(GetCourseResponse{
		Course:    course,
		IsBlocked: false,
	}), nil
}

func accessDenied(course *database.Course) (api.Response, error) {
	course.Chapters = nil
	return api.Success(GetCourseResponse{
		Course:    course,
		IsBlocked: true,
	}), nil
}
