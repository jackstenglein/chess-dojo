// Package coursetest provides an in-memory repository and shared access cases
// for course handler tests.
package coursetest

import (
	"encoding/json"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"

	"github.com/aws/aws-lambda-go/events"
	"github.com/google/go-cmp/cmp"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

// Repository stores courses and users in memory. It applies the same write
// conditions as putCourseInput and deleteCourseInput. Index reads use the
// filters from scanCoursesInput and listMemberCoursesInput and return only the
// attributes in CourseCatalogIndex.
type Repository struct {
	Users   map[string]database.User
	Courses map[string]database.Course

	// If set, GetErr makes course reads fail after the replication lag check.
	GetErr error

	// Lagging simulates replication lag. GetCourse misses new writes, but
	// GetCourseForWrite sees them.
	Lagging      bool
	unreplicated map[string]bool

	// If set, PutErr makes every put fail without storing the course.
	PutErr error

	// BeforePut and BeforeDelete let tests change the store between a handler's
	// read and its write.
	BeforePut    func(r *Repository)
	BeforeDelete func(r *Repository)

	// A positive PageSize limits how many items an index read examines per
	// page. DynamoDB filters each page after pagination, so even an empty page
	// can have a next key.
	PageSize int

	Puts    int
	Deletes int
}

func NewRepository() *Repository {
	return &Repository{Users: map[string]database.User{}, Courses: map[string]database.Course{}}
}

func key(courseType, id string) string {
	return courseType + "/" + id
}

// Store saves a copy of the course without any condition.
func (r *Repository) Store(course database.Course) {
	r.Courses[key(string(course.Type), course.Id)] = copyCourse(course)
}

// Stored returns the stored course and whether it exists.
func (r *Repository) Stored(courseType, id string) (database.Course, bool) {
	c, ok := r.Courses[key(courseType, id)]
	return c, ok
}

func (r *Repository) GetUser(username string) (*database.User, error) {
	u, ok := r.Users[username]
	if !ok {
		return nil, errors.New(404, "Invalid request: user not found", "")
	}
	return &u, nil
}

func (r *Repository) GetCourse(courseType, id string) (*database.Course, error) {
	if r.unreplicated[key(courseType, id)] {
		return nil, errors.New(404, "Invalid request: resource not found", "")
	}
	return r.GetCourseForWrite(courseType, id)
}

func (r *Repository) GetCourseForWrite(courseType, id string) (*database.Course, error) {
	if r.GetErr != nil {
		return nil, r.GetErr
	}
	c, ok := r.Courses[key(courseType, id)]
	if !ok {
		return nil, errors.New(404, "Invalid request: resource not found", "")
	}
	c = copyCourse(c)
	return &c, nil
}

func (r *Repository) SetCourse(course *database.Course, baseRevision string) error {
	return r.put(course, baseRevision, true)
}

func (r *Repository) AdminSetCourse(course *database.Course, baseRevision string) error {
	return r.put(course, baseRevision, false)
}

func (r *Repository) put(course *database.Course, base string, requireOwner bool) error {
	if r.BeforePut != nil {
		r.BeforePut(r)
	}
	if r.PutErr != nil {
		return r.PutErr
	}

	stored, exists := r.Courses[key(string(course.Type), course.Id)]
	ownerOK := !requireOwner || !exists || stored.Owner == course.Owner
	var revisionOK bool
	switch {
	case exists && stored.Revision == course.Revision:
		revisionOK = true
	case base == "":
		revisionOK = !exists || stored.Revision == ""
	default:
		revisionOK = exists && stored.Revision == base
	}
	if !ownerOK || !revisionOK {
		return errors.New(409, "Invalid request: the course was changed by someone else since you loaded it", "")
	}

	r.Store(*course)
	if r.Lagging {
		if r.unreplicated == nil {
			r.unreplicated = map[string]bool{}
		}
		r.unreplicated[key(string(course.Type), course.Id)] = true
	}
	r.Puts++
	return nil
}

func (r *Repository) ListCourses(courseType, startKey string, publishedOnly bool) ([]database.Course, string, error) {
	courses, next := r.indexRead(startKey, func(c database.Course) bool {
		return string(c.Type) == courseType && (!publishedOnly || c.IsPublished())
	})
	return courses, next, nil
}

func (r *Repository) ScanCourses(startKey string, publishedOnly bool) ([]database.Course, string, error) {
	courses, next := r.indexRead(startKey, func(c database.Course) bool {
		return c.Type != database.Member && (!publishedOnly || c.IsPublished())
	})
	return courses, next, nil
}

func (r *Repository) ListMemberCourses(owner, startKey string) ([]database.Course, string, error) {
	courses, next := r.indexRead(startKey, func(c database.Course) bool {
		return c.Type == database.Member && c.Owner == owner
	})
	return courses, next, nil
}

func (r *Repository) indexRead(startKey string, keep func(database.Course) bool) ([]database.Course, string) {
	keys := make([]string, 0, len(r.Courses))
	for k := range r.Courses {
		keys = append(keys, k)
	}
	slices.Sort(keys)

	start := 0
	if startKey != "" {
		start, _ = slices.BinarySearch(keys, startKey)
		if start < len(keys) && keys[start] == startKey {
			start++
		}
	}
	end, next := len(keys), ""
	if r.PageSize > 0 && start+r.PageSize < len(keys) {
		end = start + r.PageSize
		next = keys[end-1]
	}

	var out []database.Course
	for _, k := range keys[start:end] {
		if c := r.Courses[k]; keep(c) {
			out = append(out, Summary(c))
		}
	}
	return out, next
}

// Summary returns only the course attributes that serverless.yml lists for
// CourseCatalogIndex. DynamoDB INCLUDE projections allow at most 20 non-key
// attributes, so whatsIncluded stays on the full course item.
func Summary(c database.Course) database.Course {
	c = copyCourse(c)
	return database.Course{
		Type:                     c.Type,
		Id:                       c.Id,
		Name:                     c.Name,
		Description:              c.Description,
		Color:                    c.Color,
		Cohorts:                  c.Cohorts,
		CohortRange:              c.CohortRange,
		IncludedTiers:                 c.IncludedTiers,
		AvailableForFreeUsers:         c.AvailableForFreeUsers,
		PurchaseOptions:               c.PurchaseOptions,
		Owner:                         c.Owner,
		OwnerDisplayName:              c.OwnerDisplayName,
		ImageUrl:                      c.ImageUrl,
		CoverURL:                      c.CoverURL,
		Kind:                          c.Kind,
		Status:                        c.Status,
		MilestoneCount:                c.MilestoneCount,
		LiveClassId:                   c.LiveClassId,
		PurchaseIncludesLiveMeetings:  c.PurchaseIncludesLiveMeetings,
		ShowOnLiveClassesPage:         c.ShowOnLiveClassesPage,
		Teacher:                       c.Teacher,
		Tags:                          c.Tags,
	}
}

func (r *Repository) UpsertLectureClass(course *database.Course) error {
	return nil
}

func (r *Repository) DeleteCourse(courseType, id, owner string) (*database.Course, error) {
	if r.BeforeDelete != nil {
		r.BeforeDelete(r)
	}
	stored, ok := r.Courses[key(courseType, id)]
	if !ok || (owner != "" && stored.Owner != owner) {
		return nil, errors.New(404, "Invalid request: course not found", "")
	}
	delete(r.Courses, key(courseType, id))
	r.Deletes++
	return &stored, nil
}

func copyCourse(c database.Course) database.Course {
	b, err := json.Marshal(c)
	if err != nil {
		panic(err)
	}
	var out database.Course
	if err := json.Unmarshal(b, &out); err != nil {
		panic(err)
	}
	return out
}

// Request returns a request from the given user, or an anonymous request when
// username is empty.
func Request(username string) api.Request {
	req := api.Request{RequestContext: events.APIGatewayV2HTTPRequestContext{RequestID: "test"}}
	if username != "" {
		req.RequestContext.Authorizer = &events.APIGatewayV2HTTPRequestContextAuthorizerDescription{
			JWT: &events.APIGatewayV2HTTPRequestContextAuthorizerJWTDescription{
				Claims: map[string]string{"cognito:username": username},
			},
		}
	}
	return req
}

// Want describes the expected response. Course lists the fields to check in the
// stored or returned course. A null value matches a null or missing field.
type Want struct {
	Status          int            `json:"status"`
	MessageIncludes string         `json:"messageIncludes"`
	Course          map[string]any `json:"course"`
	IsBlocked       *bool          `json:"isBlocked"`
	Ids             []string       `json:"ids"`
}

type WriteCase struct {
	Row                string         `json:"row"`
	Caller             *string        `json:"caller"`
	Body               string         `json:"body"`
	Patch              map[string]any `json:"patch"`
	Stored             *string        `json:"stored"`
	OwnedMemberCourses int            `json:"ownedMemberCourses"`
	Want               Want           `json:"want"`
}

type ReadCase struct {
	Row    string  `json:"row"`
	Caller *string `json:"caller"`
	Stored string  `json:"stored"`
	Want   Want    `json:"want"`
}

type ListCase struct {
	Row    string            `json:"row"`
	Caller *string           `json:"caller"`
	Path   string            `json:"path"`
	Type   string            `json:"type"`
	Query  map[string]string `json:"query"`
	Want   Want              `json:"want"`
}

type DeleteCase struct {
	Row    string  `json:"row"`
	Caller *string `json:"caller"`
	Type   string  `json:"type"`
	Id     string  `json:"id"`
	Stored *string `json:"stored"`
	Want   Want    `json:"want"`
}

// Cases holds the access tests in testdata/access_cases.json. The frontend's
// fake course server runs the same cases.
type Cases struct {
	Users   map[string]database.User  `json:"users"`
	Courses map[string]map[string]any `json:"courses"`
	Write   []WriteCase               `json:"write"`
	Read    []ReadCase                `json:"read"`
	List    []ListCase                `json:"list"`
	Delete  []DeleteCase              `json:"delete"`
}

func LoadCases(t *testing.T) *Cases {
	t.Helper()
	_, file, _, _ := runtime.Caller(0)
	data, err := os.ReadFile(filepath.Join(filepath.Dir(file), "..", "testdata", "access_cases.json"))
	if err != nil {
		t.Fatal(err)
	}
	var cases Cases
	if err := json.Unmarshal(data, &cases); err != nil {
		t.Fatal(err)
	}
	return &cases
}

// Body returns the named course with the patch applied, as JSON.
func (c *Cases) Body(t *testing.T, name string, patch map[string]any) string {
	t.Helper()
	fields, ok := c.Courses[name]
	if !ok {
		t.Fatalf("no course %q in the cases", name)
	}
	merged := map[string]any{}
	for k, v := range fields {
		merged[k] = v
	}
	for k, v := range patch {
		merged[k] = v
	}
	b, err := json.Marshal(merged)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

// Course returns the named course.
func (c *Cases) Course(t *testing.T, name string) database.Course {
	t.Helper()
	var course database.Course
	if err := json.Unmarshal([]byte(c.Body(t, name, nil)), &course); err != nil {
		t.Fatal(err)
	}
	return course
}

// Repository returns a store with every user and the named courses.
func (c *Cases) Repository(t *testing.T, courses ...string) *Repository {
	t.Helper()
	r := NewRepository()
	for name, u := range c.Users {
		r.Users[name] = u
	}
	for _, name := range courses {
		r.Store(c.Course(t, name))
	}
	return r
}

// AllCourseNames returns the names of every course in the cases.
func (c *Cases) AllCourseNames() []string {
	var names []string
	for name := range c.Courses {
		names = append(names, name)
	}
	return names
}

// CheckResponse compares the status and message of a response with the case.
func CheckResponse(t *testing.T, resp api.Response, want Want) {
	t.Helper()
	if resp.StatusCode != want.Status {
		t.Fatalf("status = %d, want %d; body = %s", resp.StatusCode, want.Status, resp.Body)
	}
	if resp.StatusCode != 200 {
		var body struct {
			Code    int    `json:"code"`
			Message string `json:"message"`
		}
		if err := json.Unmarshal([]byte(resp.Body), &body); err != nil {
			t.Fatalf("error body %q: %v", resp.Body, err)
		}
		if body.Code != want.Status || body.Message == "" {
			t.Errorf("error body = %s, want code %d and a message", resp.Body, want.Status)
		}
		if !strings.Contains(body.Message, want.MessageIncludes) {
			t.Errorf("message = %q, want it to include %q", body.Message, want.MessageIncludes)
		}
	}
}

// CheckCourse compares the fields listed in want with the course.
func CheckCourse(t *testing.T, course database.Course, want map[string]any) {
	t.Helper()
	b, err := json.Marshal(course)
	if err != nil {
		t.Fatal(err)
	}
	var got map[string]any
	if err := json.Unmarshal(b, &got); err != nil {
		t.Fatal(err)
	}
	for field, value := range want {
		if diff := cmp.Diff(value, got[field]); diff != "" {
			t.Errorf("course.%s mismatch (-want +got):\n%s", field, diff)
		}
	}
}
