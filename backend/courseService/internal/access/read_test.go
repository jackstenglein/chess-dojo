package access

import (
	"testing"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

func subscribed(tier database.SubscriptionTier) *database.User {
	return &database.User{
		Username:           "u",
		SubscriptionStatus: database.SubscriptionStatus_Subscribed,
		SubscriptionTier:   tier,
	}
}

func TestCourseContentAccessMatrix(t *testing.T) {
	workshop := &database.Course{
		Id:                    "w1",
		IncludedTiers:         database.WorkshopSubscriptionTiers(),
		AvailableForFreeUsers: true,
	}
	opening := &database.Course{
		Id:            "o1",
		IncludedTiers: database.AllPaidCourseTiers(),
	}

	cases := []struct {
		name   string
		user   *database.User
		course *database.Course
		want   bool
	}{
		{"admin", &database.User{IsAdmin: true}, workshop, true},
		{"free", &database.User{Username: "free"}, workshop, false},
		{"core workshop", subscribed(database.SubscriptionTier_Basic), workshop, false},
		{"workshops workshop", subscribed(database.SubscriptionTier_Lecture), workshop, true},
		{"sensei workshop", subscribed(database.SubscriptionTier_GameReview), workshop, true},
		{"core opening", subscribed(database.SubscriptionTier_Basic), opening, true},
		{"purchased free", &database.User{Username: "free", PurchasedCourses: map[string]bool{"w1": true}}, workshop, true},
		{"purchased lapsed", &database.User{Username: "lapsed", PurchasedCourses: map[string]bool{"w1": true}}, &database.Course{Id: "w1", AvailableForFreeUsers: false}, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := CourseContentAccess(tc.user, tc.course); got != tc.want {
				t.Errorf("CourseContentAccess = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestCourseLiveMeetingAccess(t *testing.T) {
	course := &database.Course{
		Id:                           "w1",
		IncludedTiers:                database.WorkshopSubscriptionTiers(),
		PurchaseIncludesLiveMeetings: false,
	}
	buyer := &database.User{Username: "buyer", PurchasedCourses: map[string]bool{"w1": true}}
	if CourseLiveMeetingAccess(buyer, course) {
		t.Fatal("recordings-only purchase should not grant live meetings")
	}
	course.PurchaseIncludesLiveMeetings = true
	if !CourseLiveMeetingAccess(buyer, course) {
		t.Fatal("purchaseIncludesLiveMeetings should grant live meetings")
	}
	if CourseLiveMeetingAccess(subscribed(database.SubscriptionTier_Basic), course) {
		t.Fatal("Core should not join a Workshops-only meeting")
	}
	if !CourseLiveMeetingAccess(subscribed(database.SubscriptionTier_Lecture), course) {
		t.Fatal("Workshops subscribers should join included workshops")
	}
}

func TestResolveLectureCourse(t *testing.T) {
	courses := []database.Course{
		{Id: "c1", Name: "Calculation Training", LiveClassId: "class-1"},
		{Id: "c2", Name: "Logical Chess Move by Move", LiveClassId: "class-2"},
	}
	if got := ResolveLectureCourse(&database.Event{CourseId: "c2"}, courses); got == nil || got.Id != "c2" {
		t.Fatalf("courseId lookup failed: %#v", got)
	}
	if got := ResolveLectureCourse(&database.Event{LiveClassId: "class-1"}, courses); got == nil || got.Id != "c1" {
		t.Fatalf("liveClassId lookup failed: %#v", got)
	}
	if got := ResolveLectureCourse(&database.Event{Title: "Calculation Training"}, courses); got == nil || got.Id != "c1" {
		t.Fatalf("title lookup failed: %#v", got)
	}
}
