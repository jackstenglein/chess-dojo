package database

import (
	"cmp"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"os"
	"slices"
	"strings"

	"github.com/aws/aws-sdk-go/aws/awserr"
	"github.com/aws/aws-sdk-go/service/dynamodb"
	"github.com/aws/aws-sdk-go/service/dynamodb/dynamodbattribute"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
)

// List and member-count queries can use an older index until DynamoDB
// finishes backfilling CourseCatalogIndex.
func courseSummaryIndex() string {
	return cmp.Or(os.Getenv("courseSummaryIndex"), "CourseCatalogIndex")
}

type CourseType string

const (
	Opening  CourseType = "OPENING"
	Endgame  CourseType = "ENDGAME"
	Workshop CourseType = "WORKSHOP"
	Other    CourseType = "OTHER"
	Study    CourseType = "STUDY"
	Member   CourseType = "MEMBER"
)

type CourseStatus string

const (
	CourseStatusDraft     CourseStatus = "DRAFT"
	CourseStatusPublished CourseStatus = "PUBLISHED"
)

type CourseColor string

const (
	CourseColor_White CourseColor = "White"
	CourseColor_Black CourseColor = "Black"
	CourseColor_None  CourseColor = "None"
)

func (c CourseColor) IsValid() bool {
	return c == CourseColor_White || c == CourseColor_Black || c == CourseColor_None
}

// Course contains the full information for a course. A course is
// defined as a series of related chapters designed for a specific cohort range.
type Course struct {
	// The type of the course and the hash key of the table.
	Type CourseType `dynamodbav:"type" json:"type"`

	// The id of the course and the range key of the table.
	Id string `dynamodbav:"id" json:"id"`

	// The owner of the course.
	Owner string `dynamodbav:"owner" json:"owner"`

	// The display name of the owner of the course.
	OwnerDisplayName string `dynamodbav:"ownerDisplayName" json:"ownerDisplayName"`

	// The stripe ID of the owner of the course.
	StripeId string `dynamodbav:"stripeId" json:"stripeId"`

	// The name of the course.
	Name string `dynamodbav:"name" json:"name"`

	// The description of the course.
	Description string `dynamodbav:"description" json:"description"`

	// Bullet points describing what's included in the course.
	WhatsIncluded []string `dynamodbav:"whatsIncluded" json:"whatsIncluded"`

	// The color the course is designed for.
	Color CourseColor `dynamodbav:"color" json:"color"`

	// The cohorts the course is designed for.
	Cohorts []DojoCohort `dynamodbav:"cohorts" json:"cohorts"`

	// The human-readable range of the cohorts the course is designed for.
	CohortRange string `dynamodbav:"cohortRange" json:"cohortRange"`

	// IncludedTiers are the paid subscription tiers that unlock the course.
	// An empty list means the course is sold a la carte only.
	IncludedTiers []SubscriptionTier `dynamodbav:"includedTiers" json:"includedTiers"`

	// Whether the course can be purchased by free-tier users.
	AvailableForFreeUsers bool `dynamodbav:"availableForFreeUsers" json:"availableForFreeUsers"`

	// The options to purchase the course.
	PurchaseOptions []CoursePurchaseOption `dynamodbav:"purchaseOptions" json:"purchaseOptions"`

	// The list of chapters included in the course.
	Chapters []*Chapter `dynamodbav:"chapters" json:"chapters"`

	// The thumbnail image of the course.
	ImageUrl string `dynamodbav:"imageUrl,omitempty" json:"imageUrl,omitempty"`

	// Only the cover endpoint assigns the Reader cover.
	CoverURL string       `dynamodbav:"coverUrl,omitempty" json:"coverUrl,omitempty"`
	About    *CourseAbout `dynamodbav:"about,omitempty" json:"about,omitempty"`

	// A YouTube URL introducing the course. Shown on the purchase page
	// when the viewer does not yet have access.
	VideoUrl string `dynamodbav:"videoUrl,omitempty" json:"videoUrl,omitempty"`

	// Whether the course is a draft or published. Empty is treated as published
	// for courses created before this field existed.
	Status CourseStatus `dynamodbav:"status,omitempty" json:"status,omitempty"`

	// Whether to hide the chapter indices in the table of contents.
	HideChapterIndices bool `dynamodbav:"hideChapterIndices,omitempty" json:"hideChapterIndices,omitempty"`

	// Whether to hide the module indices in the table of contents.
	HideModuleIndices bool `dynamodbav:"hideModuleIndices,omitempty" json:"hideModuleIndices,omitempty"`

	// Whether the course's games may be cloned, downloaded or copied as PGN.
	AllowExport bool `dynamodbav:"allowExport,omitempty" json:"allowExport,omitempty"`

	// Only the server sets the revision. Clients send the revision they loaded.
	Revision string `dynamodbav:"revision,omitempty" json:"revision,omitempty"`

	// The Reader uses this mode for items without their own mode. The database
	// stores it as a string.
	DefaultMode string `dynamodbav:"defaultMode,omitempty" json:"defaultMode,omitempty"`

	// Nil offers Read and Solve. An explicit empty list allows only the chapter's own mode.
	OfferedModes []string `dynamodbav:"offeredModes,omitempty" json:"offeredModes,omitzero"`

	// The database stores the client's course label unchanged. Examples include
	// games, opening, tactics and lesson.
	Kind string `dynamodbav:"kind,omitempty" json:"kind,omitempty"`

	// The Reader editor sets this flag when items have their own IDs. The
	// database stores the flag unchanged and omits it from CourseSummaryIndex.
	ItemsKeyed bool `dynamodbav:"itemsKeyed,omitempty" json:"itemsKeyed,omitempty"`

	MilestoneMode string `dynamodbav:"milestoneMode,omitempty" json:"milestoneMode,omitempty"`
	// The server counts readable milestones on save so list requests can skip
	// loading the full course.
	MilestoneCount int `dynamodbav:"milestoneCount,omitempty" json:"milestoneCount,omitempty"`

	// LiveClassId links a WORKSHOP course to a LECTURE item in the live-classes table.
	LiveClassId string `dynamodbav:"liveClassId,omitempty" json:"liveClassId,omitempty"`

	// PurchaseIncludesLiveMeetings is true when an a la carte purchase also grants
	// access to the workshop's live meetings.
	PurchaseIncludesLiveMeetings bool `dynamodbav:"purchaseIncludesLiveMeetings,omitempty" json:"purchaseIncludesLiveMeetings,omitempty"`

	// ShowOnLiveClassesPage is true when the workshop should appear on the live-classes pages.
	ShowOnLiveClassesPage bool `dynamodbav:"showOnLiveClassesPage,omitempty" json:"showOnLiveClassesPage,omitempty"`

	// Teacher is the workshop instructor shown on live-class cards.
	Teacher string `dynamodbav:"teacher,omitempty" json:"teacher,omitempty"`

	// Tags are the workshop filters shown on the live-classes pages.
	Tags []string `dynamodbav:"tags,omitempty" json:"tags,omitempty"`

	// GoogleMeetNames match recording file names for this workshop.
	GoogleMeetNames []string `dynamodbav:"googleMeetNames,omitempty" json:"googleMeetNames,omitempty"`

	// GoogleMeetIds match recording file names for this workshop.
	GoogleMeetIds []string `dynamodbav:"googleMeetIds,omitempty" json:"googleMeetIds,omitempty"`

	// AwsS3Folder is the live-class recordings folder for this workshop.
	AwsS3Folder string `dynamodbav:"awsS3Folder,omitempty" json:"awsS3Folder,omitempty"`

	// PlaylistId is the YouTube playlist that receives new workshop recordings.
	PlaylistId string `dynamodbav:"playlistId,omitempty" json:"playlistId,omitempty"`
}

// IncludedForTier reports whether a paid subscription of the given tier unlocks the course.
func (c *Course) IncludedForTier(tier SubscriptionTier) bool {
	return slices.Contains(c.IncludedTiers, tier)
}

// HasIncludedTiers reports whether any subscription tier unlocks the course.
func (c *Course) HasIncludedTiers() bool {
	return len(c.IncludedTiers) > 0
}

// IsUnifiedWorkshop reports whether the course is linked to a live workshop.
func (c *Course) IsUnifiedWorkshop() bool {
	return c.LiveClassId != ""
}

// CourseAbout is an ordered list of the five predefined Reader questions.
type CourseAbout []CourseAboutField

type CourseAboutField struct {
	Key         string            `dynamodbav:"key" json:"key"`
	Title       string            `dynamodbav:"title,omitempty" json:"title,omitempty"`
	Hidden      bool              `dynamodbav:"hidden,omitempty" json:"hidden,omitempty"`
	Text        string            `dynamodbav:"text,omitempty" json:"text,omitempty"`
	Author      string            `dynamodbav:"author,omitempty" json:"author,omitempty"`
	SourceLabel string            `dynamodbav:"sourceLabel,omitempty" json:"sourceLabel,omitempty"`
	SourceURL   string            `dynamodbav:"sourceUrl,omitempty" json:"sourceUrl,omitempty"`
	Steps       []string          `dynamodbav:"steps,omitempty" json:"steps,omitempty"`
	Outcomes    []string          `dynamodbav:"outcomes,omitempty" json:"outcomes,omitempty"`
	References  []CourseReference `dynamodbav:"references,omitempty" json:"references,omitempty"`
}

type CourseReference struct {
	Label string `dynamodbav:"label" json:"label"`
	URL   string `dynamodbav:"url,omitempty" json:"url,omitempty"`
}

// IsPublished returns true if the course should be visible to non-admin users.
func (c *Course) IsPublished() bool {
	return c.Status == "" || c.Status == CourseStatusPublished
}

// Represents a way to purchase a course.
type CoursePurchaseOption struct {
	// The name of the purchase option.
	Name string `dynamodbav:"name" json:"name"`

	// The normal, full-price of the purchase option in cents.
	FullPrice int `dynamodbav:"fullPrice" json:"fullPrice"`

	// The current price of the purchase option in cents. If non-positive, then FullPrice is used instead.
	CurrentPrice int `dynamodbav:"currentPrice" json:"currentPrice"`

	// A list of selling points for the purchase option.
	SellingPoints []CourseSellingPoint `dynamodbav:"sellingPoints,omitempty" json:"sellingPoints,omitempty"`

	// A list of course ids this purchase option gives access to. If not present, the containing course ID is used.
	CourseIds []string `dynamodbav:"courseIds,omitempty" json:"courseIds,omitempty"`
}

// A specific selling point for a course.
type CourseSellingPoint struct {
	// A short description of the selling point.
	Description string `dynamodbav:"description" json:"description"`

	// Whether the selling point is included or not.
	Included bool `dynamodbav:"included" json:"included"`
}

// Chapter contains the information for a single course chapter.
type Chapter struct {
	// The name of the chapter.
	Name string `dynamodbav:"name" json:"name"`

	// The FEN to display as the thumbnail of the chapter.
	ThumbnailFen string `dynamodbav:"thumbnailFen" json:"thumbnailFen"`

	// The board orientation of the thumbnail.
	ThumbnailOrientation string `dynamodbav:"thumbnailOrientation" json:"thumbnailOrientation"`

	MilestoneDescription string `dynamodbav:"milestoneDescription,omitempty" json:"milestoneDescription,omitempty"`
	MilestoneTasks       string `dynamodbav:"milestoneTasks,omitempty" json:"milestoneTasks,omitempty"`

	// The list of modules within the chapter.
	Modules []*CourseModule `dynamodbav:"modules" json:"modules"`
}

type CourseModuleType string

const (
	Video             CourseModuleType = "VIDEO"
	PgnViewer         CourseModuleType = "PGN_VIEWER"
	SparringPositions CourseModuleType = "SPARRING_POSITIONS"
	ModelGames        CourseModuleType = "MODEL_GAMES"
	Themes            CourseModuleType = "THEMES"
	Exercises         CourseModuleType = "EXERCISES"
)

type Coach string

const (
	Jesse  Coach = "JESSE"
	Kostya Coach = "KOSTYA"
	David  Coach = "DAVID"
)

// CourseModule is a single activity within a course chapter.
type CourseModule struct {
	// The optional id of the module. Used mainly for exercises to
	// persist progress on the exercises
	Id string `dynamodbav:"id" json:"id"`

	// The name of the module.
	Name string `dynamodbav:"name" json:"name"`

	// The type of the module.
	Type CourseModuleType `dynamodbav:"type" json:"type"`

	// The description of the module.
	Description string `dynamodbav:"description" json:"description"`

	// A body of text that appears after the main content of the module.
	Postscript string `dynamodbav:"postscript" json:"postscript"`

	// The URLs of embedded videos, if any exist. Generally used only if
	// type is Video.
	VideoUrls []string `dynamodbav:"videoUrls" json:"videoUrls"`

	// A list of PGN texts for the module. Generally used only if type is
	// PgnViewer, ModelGames or Exercises.
	Pgns []string `dynamodbav:"pgns" json:"pgns"`

	// The coach to use for Exercises
	Coach Coach `dynamodbav:"coach" json:"coach"`

	// The positions of the module. Generally used only if type is
	// SparringPositions.
	Positions []*Position `dynamodbav:"positions" json:"positions"`

	// The default board orientation for the module.
	BoardOrientation string `dynamodbav:"boardOrientation" json:"boardOrientation"`
}

// CourseGetter provides an interface for fetching Courses.
type CourseGetter interface {
	// Required to fetch the user's course permissions.
	UserGetter

	// GetCourse returns the course with the provided type and id.
	GetCourse(courseType, id string) (*Course, error)
}

// ConsistentCourseGetter is a CourseGetter that can also read the current row.
type ConsistentCourseGetter interface {
	CourseGetter

	// GetCourseForWrite reads the current row from the base table.
	GetCourseForWrite(courseType, id string) (*Course, error)
}

// GetCourseOrConfirmMissing retries a 404 with a strongly consistent read so
// the editor or Reader won't discard a local copy during replication lag.
func GetCourseOrConfirmMissing(repo ConsistentCourseGetter, courseType, id string) (*Course, error) {
	course, err := repo.GetCourse(courseType, id)
	var aerr *errors.Error
	if errors.As(err, &aerr) && aerr.Code == 404 {
		return repo.GetCourseForWrite(courseType, id)
	}
	return course, err
}

// GetCourse returns the course with the provided type and id.
func (repo *dynamoRepository) GetCourse(courseType, id string) (*Course, error) {
	return repo.getCourse(courseType, id, false)
}

// GetCourseForWrite reads the current course from the base table.
func (repo *dynamoRepository) GetCourseForWrite(courseType, id string) (*Course, error) {
	return repo.getCourse(courseType, id, true)
}

func (repo *dynamoRepository) getCourse(courseType, id string, consistent bool) (*Course, error) {
	input := &dynamodb.GetItemInput{
		Key: map[string]*dynamodb.AttributeValue{
			"type": {S: new(courseType)},
			"id":   {S: new(id)},
		},
		ConsistentRead: new(consistent),
		TableName:      new(courseTable),
	}

	course := Course{}
	if err := repo.getItem(input, &course); err != nil {
		return nil, err
	}
	course.About = course.About.Canonical()
	return &course, nil
}

// CourseLister provides an interface for listing courses.
type CourseLister interface {
	// ListCourses returns a list of courses with the provided type.
	ListCourses(courseType, startKey string, publishedOnly bool) ([]Course, string, error)

	// ScanCourses returns a page of courses excluding MEMBER courses.
	ScanCourses(startKey string, publishedOnly bool) ([]Course, string, error)

	// ListMemberCourses returns a page of the owner's MEMBER courses, including
	// drafts.
	ListMemberCourses(owner, startKey string) ([]Course, string, error)
}

func applyPublishedOnlyFilter(names map[string]*string, values map[string]*dynamodb.AttributeValue) (string, map[string]*string, map[string]*dynamodb.AttributeValue) {
	values[":published"] = &dynamodb.AttributeValue{S: new(string(CourseStatusPublished))}
	names["#status"] = new("status")
	return "attribute_not_exists(#status) OR #status = :published", names, values
}

// ListCourses returns a list of courses with the provided type.
func (repo *dynamoRepository) ListCourses(courseType, startKey string, publishedOnly bool) ([]Course, string, error) {
	values := map[string]*dynamodb.AttributeValue{
		":type": {S: new(courseType)},
	}
	input := &dynamodb.QueryInput{
		KeyConditionExpression: new("#type = :type"),
		ExpressionAttributeNames: map[string]*string{
			"#type": new("type"),
		},
		ExpressionAttributeValues: values,
		IndexName:                 new(courseSummaryIndex()),
		TableName:                 new(courseTable),
	}
	if publishedOnly {
		filter, filterNames, filterValues := applyPublishedOnlyFilter(input.ExpressionAttributeNames, values)
		input.FilterExpression = new(filter)
		input.ExpressionAttributeNames = filterNames
		input.ExpressionAttributeValues = filterValues
	}
	var courses []Course
	lastKey, err := repo.query(input, startKey, &courses)
	if err != nil {
		return nil, "", err
	}
	return courses, lastKey, nil
}

// ScanCourses returns a page of courses excluding MEMBER courses.
func (repo *dynamoRepository) ScanCourses(startKey string, publishedOnly bool) ([]Course, string, error) {
	var courses []Course
	lastKey, err := repo.scan(scanCoursesInput(publishedOnly), startKey, &courses)
	if err != nil {
		return nil, "", err
	}
	return courses, lastKey, nil
}

func scanCoursesInput(publishedOnly bool) *dynamodb.ScanInput {
	names := map[string]*string{"#type": new("type")}
	values := map[string]*dynamodb.AttributeValue{":member": {S: new(string(Member))}}
	filter := "#type <> :member"
	if publishedOnly {
		var published string
		published, names, values = applyPublishedOnlyFilter(names, values)
		filter += " AND (" + published + ")"
	}
	return &dynamodb.ScanInput{
		FilterExpression:          new(filter),
		ExpressionAttributeNames:  names,
		ExpressionAttributeValues: values,
		IndexName:                 new(courseSummaryIndex()),
		TableName:                 new(courseTable),
	}
}

// ListMemberCourses returns a page of the owner's MEMBER courses, including
// drafts.
func (repo *dynamoRepository) ListMemberCourses(owner, startKey string) ([]Course, string, error) {
	var courses []Course
	lastKey, err := repo.query(listMemberCoursesInput(owner), startKey, &courses)
	if err != nil {
		return nil, "", err
	}
	return courses, lastKey, nil
}

// listMemberCoursesInput queries the whole MEMBER partition and filters by
// owner because no index uses owner as a key.
func listMemberCoursesInput(owner string) *dynamodb.QueryInput {
	return &dynamodb.QueryInput{
		KeyConditionExpression: new("#type = :type"),
		FilterExpression:       new("#owner = :owner"),
		ExpressionAttributeNames: map[string]*string{
			"#type":  new("type"),
			"#owner": new("owner"),
		},
		ExpressionAttributeValues: map[string]*dynamodb.AttributeValue{
			":type":  {S: new(string(Member))},
			":owner": {S: new(owner)},
		},
		IndexName: new(courseSummaryIndex()),
		TableName: new(courseTable),
	}
}

// ScanAllCourses reads every course from the base table, including drafts.
// CourseSummaryIndex omits videoUrl and chapters, which callers need to
// tell which modules embed a video.
func (repo *dynamoRepository) ScanAllCourses() ([]Course, error) {
	var courses []Course
	var startKey string
	for {
		var page []Course
		nextKey, err := repo.scan(scanAllCoursesInput(), startKey, &page)
		if err != nil {
			return nil, err
		}
		courses = append(courses, page...)
		if nextKey == "" || nextKey == startKey {
			return courses, nil
		}
		startKey = nextKey
	}
}

// scanAllCoursesInput excludes MEMBER courses so the public video index lists
// neither member drafts nor published member courses.
func scanAllCoursesInput() *dynamodb.ScanInput {
	return &dynamodb.ScanInput{
		TableName:                 new(courseTable),
		ProjectionExpression:      new("#type, id, videoUrl, chapters"),
		FilterExpression:          new("#type <> :member"),
		ExpressionAttributeNames:  map[string]*string{"#type": new("type")},
		ExpressionAttributeValues: map[string]*dynamodb.AttributeValue{":member": {S: new(string(Member))}},
	}
}

// CourseSetter provides an interface for setting Courses.
type CourseSetter interface {
	// Required to fetch the user's coach permissions.
	UserGetter

	// SetCourse saves the provided course to the database. Existing courses
	// require a matching owner. The stored revision must match baseRevision or
	// course.Revision. A failed condition returns 409.
	SetCourse(course *Course, baseRevision string) error

	// AdminSetCourse saves the provided course without an owner condition.
	// It uses the same revision check as SetCourse.
	AdminSetCourse(course *Course, baseRevision string) error

	// GetCourseForWrite uses a strongly consistent read so a write cannot
	// mistake a newly saved course for a deleted one.
	GetCourseForWrite(courseType, id string) (*Course, error)
}

// CourseRevision hashes the base revision, a line feed and the course JSON
// without its revision field. It returns the first 16 hex characters of the
// SHA-256 digest. Including the base lets the server reject stale requests even
// if the content reverts. Retrying the same save after a lost response produces
// the same revision.
func CourseRevision(base string, course *Course) string {
	content := *course
	content.Revision = ""
	b, _ := json.Marshal(content)
	sum := sha256.Sum256([]byte(base + "\n" + string(b)))
	return hex.EncodeToString(sum[:])[:16]
}

// SetCourse saves the provided course to the database.
func (repo *dynamoRepository) SetCourse(course *Course, baseRevision string) error {
	return repo.putCourse(course, baseRevision, true)
}

// AdminSetCourse saves the provided course without an owner condition.
func (repo *dynamoRepository) AdminSetCourse(course *Course, baseRevision string) error {
	return repo.putCourse(course, baseRevision, false)
}

func (repo *dynamoRepository) putCourse(course *Course, baseRevision string, requireOwner bool) error {
	input, err := putCourseInput(course, baseRevision, requireOwner)
	if err != nil {
		return err
	}
	_, err = repo.svc.PutItem(input)
	return putCourseError(err)
}

// putCourseInput accepts either the base revision or course.Revision so an
// identical retry succeeds after the first write commits.
func putCourseInput(course *Course, baseRevision string, requireOwner bool) (*dynamodb.PutItemInput, error) {
	item, err := dynamodbattribute.MarshalMap(course)
	if err != nil {
		return nil, errors.New(500, "Temporary server error", "Unable to marshal course")
	}

	// MarshalMap omits empty slices. The Reader needs to distinguish an empty
	// list of modes from an absent policy.
	if course.OfferedModes != nil && len(course.OfferedModes) == 0 {
		item["offeredModes"] = &dynamodb.AttributeValue{L: []*dynamodb.AttributeValue{}}
	}

	names := map[string]*string{"#revision": new("revision")}
	values := map[string]*dynamodb.AttributeValue{":next": {S: new(course.Revision)}}
	condition := "attribute_not_exists(#revision) OR #revision = :next"
	if baseRevision != "" {
		condition = "#revision = :base OR #revision = :next"
		values[":base"] = &dynamodb.AttributeValue{S: new(baseRevision)}
	}
	if requireOwner {
		condition = "(attribute_not_exists(id) OR #owner = :owner) AND (" + condition + ")"
		names["#owner"] = new("owner")
		values[":owner"] = &dynamodb.AttributeValue{S: new(course.Owner)}
	}

	return &dynamodb.PutItemInput{
		Item:                      item,
		TableName:                 new(courseTable),
		ConditionExpression:       new(condition),
		ExpressionAttributeNames:  names,
		ExpressionAttributeValues: values,
	}, nil
}

func putCourseError(err error) error {
	if err == nil {
		return nil
	}
	if aerr, ok := err.(*dynamodb.ConditionalCheckFailedException); ok {
		return errors.Wrap(409, "Invalid request: the course was changed by someone else since you loaded it", "Dynamo conditional check failed", aerr)
	}
	if aerr, ok := err.(awserr.Error); ok && aerr.Code() == "ValidationException" && strings.Contains(strings.ToLower(aerr.Message()), "item size") {
		return errors.Wrap(413, "Invalid request: the course is larger than the 400 KB a course can hold", "Dynamo item size exceeded", aerr)
	}
	return errors.Wrap(500, "Temporary server error", "Failed Dynamo PutItem", err)
}

const courseNotFoundMessage = "Invalid request: course not found"

// CourseNotFound returns the same 404 for missing and hidden courses so callers
// cannot tell them apart.
func CourseNotFound() error {
	return errors.New(404, courseNotFoundMessage, "")
}

// CourseDeleter supports reading and deleting courses.
type CourseDeleter interface {
	ConsistentCourseGetter

	// DeleteCourse returns the row it deletes. A nonempty owner must match the
	// stored owner. The method returns 404 if the course is missing or the
	// owner does not match.
	DeleteCourse(courseType, id, owner string) (*Course, error)
}

// DeleteCourse deletes the provided course.
func (repo *dynamoRepository) DeleteCourse(courseType, id, owner string) (*Course, error) {
	result, err := repo.svc.DeleteItem(deleteCourseInput(courseType, id, owner))
	if err != nil {
		return nil, deleteCourseError(err)
	}
	var deleted Course
	if err := dynamodbattribute.UnmarshalMap(result.Attributes, &deleted); err != nil {
		return nil, errors.Wrap(500, "Temporary server error", "Failed to unmarshal deleted course", err)
	}
	return &deleted, nil
}

func deleteCourseInput(courseType, id, owner string) *dynamodb.DeleteItemInput {
	input := &dynamodb.DeleteItemInput{
		Key: map[string]*dynamodb.AttributeValue{
			"type": {S: new(courseType)},
			"id":   {S: new(id)},
		},
		ConditionExpression: new("attribute_exists(id)"),
		ReturnValues:        new(dynamodb.ReturnValueAllOld),
		TableName:           new(courseTable),
	}
	if owner != "" {
		input.ConditionExpression = new("#owner = :owner")
		input.ExpressionAttributeNames = map[string]*string{"#owner": new("owner")}
		input.ExpressionAttributeValues = map[string]*dynamodb.AttributeValue{":owner": {S: new(owner)}}
	}
	return input
}

func deleteCourseError(err error) error {
	if err == nil {
		return nil
	}
	if aerr, ok := err.(*dynamodb.ConditionalCheckFailedException); ok {
		return errors.Wrap(404, courseNotFoundMessage, "Dynamo conditional check failed", aerr)
	}
	return errors.Wrap(500, "Temporary server error", "Failed Dynamo DeleteItem", err)
}
