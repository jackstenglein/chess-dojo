package database

import (
	"slices"
	"strings"
)

// PaidCourseTiers are the subscription tiers that can appear in IncludedTiers.
var PaidCourseTiers = []SubscriptionTier{
	SubscriptionTier_Basic,
	SubscriptionTier_Lecture,
	SubscriptionTier_GameReview,
}

// ValidIncludedTiers reports whether every listed tier is a paid course tier
// and no tier is repeated.
func ValidIncludedTiers(tiers []SubscriptionTier) bool {
	seen := make(map[SubscriptionTier]bool, len(tiers))
	for _, tier := range tiers {
		if !slices.Contains(PaidCourseTiers, tier) || seen[tier] {
			return false
		}
		seen[tier] = true
	}
	return true
}

// AllPaidCourseTiers returns the includedTiers value that matches the old
// includedWithSubscription=true behavior.
func AllPaidCourseTiers() []SubscriptionTier {
	return append([]SubscriptionTier(nil), PaidCourseTiers...)
}

// WorkshopSubscriptionTiers returns the default includedTiers for a unified workshop.
func WorkshopSubscriptionTiers() []SubscriptionTier {
	return []SubscriptionTier{SubscriptionTier_Lecture, SubscriptionTier_GameReview}
}

// CourseContentAccess reports whether the caller may read a published catalogue course.
func CourseContentAccess(caller *User, course *Course) bool {
	if caller == nil || course == nil {
		return false
	}
	if caller.IsAdmin {
		return true
	}
	if caller.IsSubscribed() && course.IncludedForTier(caller.GetSubscriptionTier()) {
		return true
	}
	if caller.PurchasedCourses[course.Id] && (caller.IsSubscribed() || course.AvailableForFreeUsers) {
		return true
	}
	return false
}

// CourseLiveMeetingAccess reports whether the caller may join a unified workshop's live meetings.
func CourseLiveMeetingAccess(caller *User, course *Course) bool {
	if caller == nil || course == nil {
		return false
	}
	if caller.IsAdmin {
		return true
	}
	if caller.IsSubscribed() && course.IncludedForTier(caller.GetSubscriptionTier()) {
		return true
	}
	return caller.PurchasedCourses[course.Id] && course.PurchaseIncludesLiveMeetings
}

// WorkshopCourseLister lists catalogue workshop courses.
type WorkshopCourseLister interface {
	ListCourses(courseType, startKey string, publishedOnly bool) ([]Course, string, error)
}

// LoadWorkshopCourses returns every published WORKSHOP course summary.
func LoadWorkshopCourses(repo WorkshopCourseLister) ([]Course, error) {
	var courses []Course
	startKey := ""
	for {
		page, next, err := repo.ListCourses(string(Workshop), startKey, true)
		if err != nil {
			return nil, err
		}
		courses = append(courses, page...)
		if next == "" {
			return courses, nil
		}
		startKey = next
	}
}

// ResolveLectureCourse finds the unified workshop for a lecture-tier event.
func ResolveLectureCourse(event *Event, courses []Course) *Course {
	if event == nil {
		return nil
	}
	if event.CourseId != "" {
		for i := range courses {
			if courses[i].Id == event.CourseId {
				return &courses[i]
			}
		}
	}
	if event.LiveClassId != "" {
		for i := range courses {
			if courses[i].LiveClassId == event.LiveClassId {
				return &courses[i]
			}
		}
	}
	title := strings.TrimSpace(event.Title)
	if title == "" {
		return nil
	}
	for i := range courses {
		if strings.EqualFold(strings.TrimSpace(courses[i].Name), title) {
			return &courses[i]
		}
	}
	return nil
}

// CanJoinLectureEvent reports whether the caller may see a lecture event's Meet URL.
func CanJoinLectureEvent(caller *User, event *Event, course *Course) bool {
	if caller == nil {
		return false
	}
	if caller.IsAdmin || caller.GetIsCalendarAdmin() || (event != nil && event.Owner == caller.Username) {
		return true
	}
	if course != nil {
		return CourseLiveMeetingAccess(caller, course)
	}
	tier := caller.GetSubscriptionTier()
	return tier == SubscriptionTier_Lecture || tier == SubscriptionTier_GameReview
}
