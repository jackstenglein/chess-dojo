package access

import "github.com/jackstenglein/chess-dojo-scheduler/backend/database"

// LoadWorkshopCourses returns every published WORKSHOP course summary.
func LoadWorkshopCourses(repo database.WorkshopCourseLister) ([]database.Course, error) {
	return database.LoadWorkshopCourses(repo)
}

// ResolveLectureCourse finds the unified workshop for a lecture-tier event.
func ResolveLectureCourse(event *database.Event, courses []database.Course) *database.Course {
	return database.ResolveLectureCourse(event, courses)
}

// CanJoinLectureEvent reports whether the caller may see a lecture event's Meet URL.
func CanJoinLectureEvent(caller *database.User, event *database.Event, course *database.Course) bool {
	return database.CanJoinLectureEvent(caller, event, course)
}
