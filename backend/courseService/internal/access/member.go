// Package access defines the access rules shared by course handlers.
package access

import (
	"os"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

// CheckMemberCourseWrite restricts MEMBER course writes to admins unless the
// deployment sets memberCourses to "subscribers".
func CheckMemberCourseWrite(user *database.User, typ database.CourseType) error {
	if typ == database.Member && !user.IsAdmin && os.Getenv("memberCourses") != "subscribers" {
		return errors.New(403, "Only admins can create or change personal courses.", "")
	}
	return nil
}
