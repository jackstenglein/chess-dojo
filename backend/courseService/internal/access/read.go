package access

import (
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

// CheckCourseRead returns nil if a signed-in caller may read the course's
// chapters. Keep it in step with the rules in get/main.go. A hidden course
// returns the same 404 as a missing one.
func CheckCourseRead(caller *database.User, course *database.Course) error {
	if caller.IsAdmin {
		return nil
	}
	if course.Type == database.Member {
		// Owners can still read their courses after their subscription ends.
		if caller.Username == course.Owner ||
			(caller.IsSubscribed() && course.Status == database.CourseStatusPublished) {
			return nil
		}
		return database.CourseNotFound()
	}
	if !course.IsPublished() {
		return database.CourseNotFound()
	}
	subscribed := caller.IsSubscribed()
	if (subscribed && course.IncludedWithSubscription) ||
		((subscribed || course.AvailableForFreeUsers) && caller.PurchasedCourses[course.Id]) {
		return nil
	}
	return errors.New(403, "Invalid request: you do not have access to this course", "")
}
