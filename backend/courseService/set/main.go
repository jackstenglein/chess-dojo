package main

import (
	"cmp"
	"context"
	"encoding/json"
	"fmt"
	"reflect"
	"regexp"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/aws/aws-lambda-go/lambda"
	"github.com/google/uuid"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/log"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/courseService/internal/access"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

var repository interface {
	database.CourseSetter
	database.CourseGetter
	ListMemberCourses(owner, startKey string) ([]database.Course, string, error)
	UpsertLectureClass(course *database.Course) error
} = database.DynamoDB

// memberCourseLimit is the number of MEMBER courses a member may own.
const memberCourseLimit = 20

// memberTextLimit sets the character limit for course, chapter and module names
// and module IDs in MEMBER courses.
const memberTextLimit = 100

var (
	readerCourseKinds  = []string{"", "games", "opening", "middlegame", "endgame", "tactics", "lesson"}
	memberCourseModes  = []string{"", "read", "solve", "memorize", "lesson", "book"}
	offeredCourseModes = []string{"read", "solve", "memorize", "lesson", "book"}
	boardOrientations  = []string{"", "white", "black"}

	// memberIdSuffix matches the part after "{owner}." in a MEMBER course ID.
	// Only the owner can reuse a deleted course's ID and links.
	memberIdSuffix = regexp.MustCompile(`^[A-Za-z0-9_-]{8,40}$`)
)

// courseOwner holds the owner fields to save with a course.
type courseOwner struct {
	username    string
	displayName string
	stripeId    string
}

// conflictResponse includes the stored course in a 409 response so the client
// can rebase its edits without another request.
type conflictResponse struct {
	Code    int              `json:"code"`
	Message string           `json:"message"`
	Course  *database.Course `json:"course"`
}

func main() {
	lambda.Start(handler)
}

func handler(ctx context.Context, event api.Request) (api.Response, error) {
	log.SetRequestId(event.RequestContext.RequestID)
	log.Infof("Event: %#v", event)

	info := api.GetUserInfo(event)
	if info.Username == "" {
		err := errors.New(403, "Invalid request: username is required", "")
		return api.Failure(err), nil
	}

	user, err := repository.GetUser(info.Username)
	if err != nil {
		return api.Failure(err), nil
	}

	course := &database.Course{}
	if err := json.Unmarshal([]byte(event.Body), course); err != nil {
		err := errors.Wrap(400, "Invalid request: body could not be unmarshalled", "json.Unmarshal failed", err)
		return api.Failure(err), nil
	}
	baseRevision := course.Revision

	// Check access before reading the course so the response cannot reveal
	// which IDs other members use.
	if err := access.CheckMemberCourseWrite(user, course.Type); err != nil {
		return api.Failure(err), nil
	}
	if err := checkMemberIdPrefix(user, course); err != nil {
		return api.Failure(err), nil
	}

	var stored *database.Course
	if course.Id != "" && course.Type != "" {
		if stored, err = fetchStored(course); err != nil {
			return api.Failure(err), nil
		}
	}
	if baseRevision != "" && stored == nil {
		return api.Failure(errors.New(404, "This course no longer exists.", "")), nil
	}

	ownedMemberCourses := 0
	if course.Type == database.Member && stored == nil {
		if ownedMemberCourses, err = countMemberCourses(user.Username); err != nil {
			return api.Failure(err), nil
		}
	}

	owner, err := authorizeWrite(user, course, stored, ownedMemberCourses)
	if err != nil {
		return api.Failure(err), nil
	}

	if stored == nil {
		if err := setNewCourseId(course, owner.username); err != nil {
			return api.Failure(err), nil
		}
	}

	aboutProvided := course.About != nil
	if err := checkCourse(course, stored); err != nil {
		return api.Failure(err), nil
	}

	if err := authorizeAbout(user, course, stored, owner.username, aboutProvided); err != nil {
		return api.Failure(err), nil
	}
	setDefaults(course, owner)
	course.CoverURL = ""
	if stored != nil {
		course.CoverURL = stored.CoverURL
	}
	course.MilestoneCount = countMilestones(course)
	course.Revision = database.CourseRevision(baseRevision, course)

	var saveErr error
	if user.IsAdmin {
		saveErr = repository.AdminSetCourse(course, baseRevision)
	} else {
		saveErr = repository.SetCourse(course, baseRevision)
	}
	var aerr *errors.Error
	if errors.As(saveErr, &aerr) && aerr.Code == 409 {
		return conflict(user, course, aerr), nil
	}
	if saveErr != nil {
		return api.Failure(saveErr), nil
	}
	if course.Type == database.Workshop && course.LiveClassId != "" {
		if err := repository.UpsertLectureClass(course); err != nil {
			return api.Failure(err), nil
		}
	}
	return api.Success(course), nil
}

// checkMemberIdPrefix requires a supplied MEMBER course ID to start with the
// caller's username and a dot. Only admins may use another owner's prefix. A
// mismatch returns 403 whether or not the course exists.
func checkMemberIdPrefix(caller *database.User, course *database.Course) error {
	if caller.IsAdmin || course.Type != database.Member || course.Id == "" {
		return nil
	}
	if !strings.HasPrefix(course.Id, caller.Username+".") {
		return errors.New(403, "Invalid request: a course id must start with your username and a dot", "")
	}
	return nil
}

// fetchStored returns the stored version of the course, or nil if none exists.
func fetchStored(course *database.Course) (*database.Course, error) {
	stored, err := repository.GetCourseForWrite(string(course.Type), course.Id)
	var aerr *errors.Error
	if errors.As(err, &aerr) && aerr.Code == 404 {
		return nil, nil
	}
	return stored, err
}

// countMemberCourses reads even empty pages because DynamoDB filters by owner
// after pagination. Concurrent creates can exceed the limit. The index is
// eventually consistent, and the count and write are separate. A strict limit
// requires a counter on the user or a transaction.
func countMemberCourses(owner string) (int, error) {
	count := 0
	startKey := ""
	for {
		courses, lastKey, err := repository.ListMemberCourses(owner, startKey)
		if err != nil {
			return 0, err
		}
		count += len(courses)
		if lastKey == "" {
			return count, nil
		}
		startKey = lastKey
	}
}

// authorizeWrite checks access to PUT /courses and returns the owner fields to
// save. A nil stored course means the caller is creating a course.
func authorizeWrite(caller *database.User, course, stored *database.Course, ownedMemberCourses int) (courseOwner, error) {
	switch {
	case caller.IsAdmin:
		return adminOwner(caller, course, stored), nil

	case course.Type == database.Member:
		if !caller.IsSubscribed() {
			return courseOwner{}, errors.New(403, "Invalid request: a subscription is required to save your own courses", "")
		}
		if stored == nil {
			if ownedMemberCourses >= memberCourseLimit {
				return courseOwner{}, errors.New(400, fmt.Sprintf("Invalid request: you can have at most %d courses of your own", memberCourseLimit), "")
			}
			return courseOwner{username: caller.Username, displayName: caller.DisplayName}, nil
		}
		if stored.Owner != caller.Username {
			return courseOwner{}, errors.New(403, "Invalid request: this course belongs to someone else", "")
		}
		return storedOwner(stored), nil

	case caller.IsCoach:
		if caller.CoachInfo == nil || caller.CoachInfo.StripeId == "" {
			return courseOwner{}, errors.New(400, "Invalid request: user must complete Stripe onboarding first", "")
		}
		if stored == nil {
			return courseOwner{username: caller.Username, displayName: caller.DisplayName, stripeId: caller.CoachInfo.StripeId}, nil
		}
		if stored.Owner != caller.Username {
			return courseOwner{}, errors.New(403, "Invalid request: this course belongs to someone else", "")
		}
		return storedOwner(stored), nil

	default:
		return courseOwner{}, errors.New(403, "Invalid request: user is not a coach or admin", "")
	}
}

// setNewCourseId assigns or validates a new course ID. Even when an admin
// creates a MEMBER course, the ID must start with "{owner}." so the owner can
// pass the prefix check on later saves.
func setNewCourseId(course *database.Course, owner string) error {
	if course.Type != database.Member {
		course.Id = cmp.Or(course.Id, uuid.NewString())
		return nil
	}
	if course.Id == "" {
		course.Id = owner + "." + uuid.NewString()
		return nil
	}
	suffix, ok := strings.CutPrefix(course.Id, owner+".")
	if !ok || !memberIdSuffix.MatchString(suffix) {
		return errors.New(400, fmt.Sprintf("Invalid request: id must be `%s.` followed by 8 to 40 of A-Z, a-z, 0-9, _ and -", owner), "")
	}
	return nil
}

func storedOwner(stored *database.Course) courseOwner {
	return courseOwner{username: stored.Owner, displayName: stored.OwnerDisplayName, stripeId: stored.StripeId}
}

// adminOwner lets an admin set the owner fields, falling back to the stored
// course and then to the admin.
func adminOwner(admin *database.User, course, stored *database.Course) courseOwner {
	owner := courseOwner{username: course.Owner, displayName: course.OwnerDisplayName, stripeId: course.StripeId}
	if stored != nil {
		owner.username = cmp.Or(owner.username, stored.Owner)
		owner.displayName = cmp.Or(owner.displayName, stored.OwnerDisplayName)
		owner.stripeId = cmp.Or(owner.stripeId, stored.StripeId)
	}
	owner.username = cmp.Or(owner.username, admin.Username)
	owner.displayName = cmp.Or(owner.displayName, admin.DisplayName)
	if admin.CoachInfo != nil {
		owner.stripeId = cmp.Or(owner.stripeId, admin.CoachInfo.StripeId)
	}
	return owner
}

// conflict checks write access again before returning the current course in a
// 409 response. Ownership may have changed since the first read.
func conflict(user *database.User, course *database.Course, cause *errors.Error) api.Response {
	stored, err := repository.GetCourseForWrite(string(course.Type), course.Id)
	if err != nil {
		return api.Failure(err)
	}
	if _, err := authorizeWrite(user, course, stored, 0); err != nil {
		return api.Failure(err)
	}
	log.Warn(cause)
	resp := api.Success(conflictResponse{
		Code:    cause.Code,
		Message: cause.PublicMessage,
		Course:  stored,
	})
	resp.StatusCode = 409
	return resp
}

func checkCourse(course, stored *database.Course) error {
	if (course.Type == database.Study || course.Type == database.Member) && !slices.Contains(readerCourseKinds, course.Kind) {
		// Allow older STUDY courses to keep an unrecognized kind.
		if course.Type != database.Study || stored == nil || course.Kind != stored.Kind {
			return invalidField("kind", "must be empty or one of games, opening, middlegame, endgame, tactics, lesson")
		}
	}
	if err := normalizeAbout(course); err != nil {
		return err
	}
	for i, mode := range course.OfferedModes {
		if !slices.Contains(offeredCourseModes, mode) || slices.Contains(course.OfferedModes[:i], mode) {
			return invalidField("offeredModes", "must contain only read, solve, memorize, lesson or book, each at most once")
		}
	}
	if err := checkMilestones(course); err != nil {
		return err
	}
	if course.Type == database.Member {
		return checkMemberCourse(course)
	}

	if course.Type == "" {
		return errors.New(400, fmt.Sprintf("Invalid course type: `%s`", course.Type), "")
	}

	if err := checkStatus(course); err != nil {
		return err
	}

	if course.Name == "" {
		return errors.New(400, "Invalid request: course name cannot be empty", "")
	}

	if course.Description == "" {
		return errors.New(400, "Invalid request: course description cannot be empty", "")
	}

	if !course.Color.IsValid() {
		return errors.New(400, fmt.Sprintf("Invalid course color: `%s`", course.Color), "")
	}

	if len(course.Cohorts) == 0 {
		return errors.New(400, "Invalid request: cohorts cannot be empty", "")
	}
	for _, c := range course.Cohorts {
		if !c.IsValid() {
			return errors.New(400, fmt.Sprintf("Invalid cohort: `%s`", c), "")
		}
	}

	if course.CohortRange == "" {
		return errors.New(400, "Invalid request: cohortRange cannot be empty", "")
	}

	if !database.ValidIncludedTiers(course.IncludedTiers) {
		return errors.New(400, "Invalid request: includedTiers must contain only BASIC, LECTURE or GAME_REVIEW, each at most once", "")
	}

	if (course.AvailableForFreeUsers || !course.HasIncludedTiers()) && len(course.PurchaseOptions) == 0 {
		return errors.New(400, "Invalid request: purchaseOptions cannot be empty when availableForFreeUsers is true or includedTiers is empty", "")
	}
	for _, option := range course.PurchaseOptions {
		if option.FullPrice < 100 {
			return errors.New(400, "Invalid request: fullPrice must be at least $1", "")
		}
		if option.CurrentPrice > 0 && option.CurrentPrice < 100 {
			return errors.New(400, "Invalid request: currentPrice must be at least $1 if set", "")
		}
		if option.CurrentPrice > option.FullPrice {
			return errors.New(400, "Invalid request: currentPrice must be less than or equal to fullPrice", "")
		}
		for _, sp := range option.SellingPoints {
			if sp.Description == "" {
				return errors.New(400, "Invalid request: selling point description cannot be empty", "")
			}
		}
	}

	return nil
}

// checkMemberCourse validates only the fields normalizeMemberCourse keeps.
// Ignoring extra fields lets the admin form and older clients save courses.
func checkMemberCourse(course *database.Course) error {
	if n := utf8.RuneCountInString(course.Name); n == 0 || n > memberTextLimit {
		return invalidField("name", fmt.Sprintf("must have 1 to %d characters", memberTextLimit))
	}
	if err := checkStatus(course); err != nil {
		return err
	}
	if !slices.Contains(memberCourseModes, course.DefaultMode) {
		return invalidField("defaultMode", "must be empty or one of read, solve, memorize, lesson, book")
	}
	for i, chapter := range course.Chapters {
		field := fmt.Sprintf("chapters[%d]", i)
		if chapter == nil {
			return invalidField(field, "cannot be null")
		}
		if utf8.RuneCountInString(chapter.Name) > memberTextLimit {
			return invalidField(field+".name", fmt.Sprintf("must have at most %d characters", memberTextLimit))
		}
		for j, module := range chapter.Modules {
			field := fmt.Sprintf("%s.modules[%d]", field, j)
			if module == nil {
				return invalidField(field, "cannot be null")
			}
			if n := utf8.RuneCountInString(module.Id); n == 0 || n > memberTextLimit {
				return invalidField(field+".id", fmt.Sprintf("must have 1 to %d characters", memberTextLimit))
			}
			if utf8.RuneCountInString(module.Name) > memberTextLimit {
				return invalidField(field+".name", fmt.Sprintf("must have at most %d characters", memberTextLimit))
			}
			if !slices.Contains(boardOrientations, module.BoardOrientation) {
				return invalidField(field+".boardOrientation", "must be empty, white or black")
			}
		}
	}
	return nil
}

func invalidField(field, rule string) error {
	return errors.New(400, "Invalid request: "+field+" "+rule, "")
}

func checkStatus(course *database.Course) error {
	if course.Status != "" && course.Status != database.CourseStatusDraft && course.Status != database.CourseStatusPublished {
		return errors.New(400, fmt.Sprintf("Invalid course status: `%s`", course.Status), "")
	}
	return nil
}

func setDefaults(course *database.Course, owner courseOwner) {
	course.Owner = owner.username
	course.OwnerDisplayName = owner.displayName
	course.StripeId = owner.stripeId

	if course.Status == "" {
		course.Status = database.CourseStatusDraft
	}
	if course.Color == "" {
		course.Color = database.CourseColor_None
	}

	for i, option := range course.PurchaseOptions {
		if len(option.CourseIds) > 0 {
			found := slices.Contains(option.CourseIds, course.Id)
			if !found {
				course.PurchaseOptions[i].CourseIds = append(option.CourseIds, course.Id)
			}
		}
	}

	if course.Type == database.Member {
		normalizeMemberCourse(course)
	}
}

// normalizeMemberCourse keeps only the fields the Reader editor writes.
// Dropping videoUrls prevents members from choosing iframe sources for other
// subscribers. Keeping catalogue fields would add them to the summary index and
// increase the data read by catalogue scans and course counts.
func normalizeMemberCourse(course *database.Course) {
	var chapters []*database.Chapter
	if course.Chapters != nil {
		chapters = make([]*database.Chapter, len(course.Chapters))
	}
	for i, chapter := range course.Chapters {
		var modules []*database.CourseModule
		if chapter.Modules != nil {
			modules = make([]*database.CourseModule, len(chapter.Modules))
		}
		for j, module := range chapter.Modules {
			modules[j] = &database.CourseModule{
				Id:               module.Id,
				Name:             module.Name,
				Type:             database.PgnViewer,
				Pgns:             module.Pgns,
				BoardOrientation: module.BoardOrientation,
			}
		}
		chapters[i] = &database.Chapter{Name: chapter.Name, Modules: modules, MilestoneDescription: chapter.MilestoneDescription, MilestoneTasks: chapter.MilestoneTasks}
	}

	*course = database.Course{
		Type:             course.Type,
		Id:               course.Id,
		Owner:            course.Owner,
		OwnerDisplayName: course.OwnerDisplayName,
		Name:             course.Name,
		Color:            database.CourseColor_None,
		Chapters:         chapters,
		Status:           course.Status,
		AllowExport:      course.AllowExport,
		Revision:         course.Revision,
		DefaultMode:      course.DefaultMode,
		OfferedModes:     course.OfferedModes,
		Kind:             course.Kind,
		About:            course.About,
		ItemsKeyed:       course.ItemsKeyed,
		MilestoneMode:    course.MilestoneMode,
	}
}

func authorizeAbout(user *database.User, course, stored *database.Course, owner string, provided bool) error {
	var previous *database.CourseAbout
	if stored != nil {
		owner = stored.Owner
		previous = stored.About.Canonical()
	}
	// Older clients omit Reader settings when saving unrelated catalogue fields.
	if !provided {
		course.About = previous
		return nil
	}
	editable := course.Type == database.Study && user.IsAdmin || course.Type == database.Member && user.Username == owner && strings.HasPrefix(course.Id, user.Username+".") && (user.IsSubscribed() || user.IsAdmin)
	if editable {
		return nil
	}
	if !reflect.DeepEqual(course.About, previous) {
		return errors.New(403, "You do not have permission to edit this course guide.", "")
	}
	return nil
}

func validateAboutURL(field, value string) error {
	if value != "" && (utf8.RuneCountInString(value) > 2048 || !database.ValidCourseSourceURL(value)) {
		return invalidField(field, "must be an absolute HTTP or HTTPS URL without credentials, at most 2048 characters")
	}
	return nil
}

func normalizeAbout(course *database.Course) error {
	const labelLimit = 300
	if course.About == nil {
		return nil
	}
	fields := *course.About
	if len(fields) > len(database.CourseAboutKeys) || (len(fields) > 0 && fields[0].Key != "introduction") {
		return invalidField("about", "must start with introduction and contain at most five questions")
	}
	seen := map[string]bool{}
	for _, f := range fields {
		if !slices.Contains(database.CourseAboutKeys, f.Key) || seen[f.Key] {
			return invalidField("about", "must contain each predefined question at most once")
		}
		seen[f.Key] = true
		if f.Key != "steps" && len(f.Steps) > 0 ||
			f.Key != "outcomes" && len(f.Outcomes) > 0 ||
			f.Key != "references" && len(f.References) > 0 ||
			f.Key != "introduction" && f.Key != "whenToCheck" && f.Text != "" ||
			f.Key != "introduction" && f.HasAttribution() {
			return invalidField("about."+f.Key, "has an answer for the wrong question")
		}
	}
	course.About = course.About.Canonical()
	if course.About == nil {
		return nil
	}
	for _, f := range *course.About {
		if utf8.RuneCountInString(f.Title) > 100 {
			return invalidField("about."+f.Key+".title", "must have at most 100 characters")
		}
		switch f.Key {
		case "introduction":
			if utf8.RuneCountInString(f.Text) > 320 {
				return invalidField("about.introduction", "must have at most 320 characters")
			}
			if utf8.RuneCountInString(f.Author) > labelLimit {
				return invalidField("about.introduction.author", fmt.Sprintf("must have at most %d characters", labelLimit))
			}
			if utf8.RuneCountInString(f.SourceLabel) > labelLimit {
				return invalidField("about.introduction.sourceLabel", fmt.Sprintf("must have at most %d characters", labelLimit))
			}
			if err := validateAboutURL("about.introduction.sourceUrl", f.SourceURL); err != nil {
				return err
			}
		case "whenToCheck":
			if utf8.RuneCountInString(f.Text) > 300 {
				return invalidField("about.whenToCheck", "must have at most 300 characters")
			}
		case "steps", "outcomes":
			items, limit := f.Steps, 4
			if f.Key == "outcomes" {
				items, limit = f.Outcomes, 5
			}
			if len(items) > limit {
				return invalidField("about."+f.Key, fmt.Sprintf("must have at most %d entries", limit))
			}
			for _, s := range items {
				if utf8.RuneCountInString(s) > 160 {
					return invalidField("about."+f.Key, "must have at most 160 characters per entry")
				}
			}
		case "references":
			if len(f.References) > 3 {
				return invalidField("about.references", "must have at most three references")
			}
			for _, r := range f.References {
				if r.Label == "" || utf8.RuneCountInString(r.Label) > labelLimit {
					return invalidField("about.references.label", fmt.Sprintf("must have between 1 and %d characters", labelLimit))
				}
				if err := validateAboutURL("about.references.url", r.URL); err != nil {
					return err
				}
			}
		}
	}
	return nil
}
