package database

import (
	"crypto/sha256"
	"fmt"
	"strings"

	"github.com/aws/aws-sdk-go/service/dynamodb"
	"github.com/google/uuid"
)

// Hash the course identity to keep user-supplied IDs out of object paths.
func courseCoverPrefix(kind CourseType, id string) string {
	sum := sha256.Sum256([]byte(string(kind) + "\x00" + id))
	return fmt.Sprintf("course-covers/%x/", sum[:16])
}

func NewCourseCoverKey(c *Course, format string) string {
	return courseCoverPrefix(c.Type, c.Id) + uuid.NewString() + "." + format
}

func CourseCoverURL(key string) string {
	return "https://" + picturesBucket + ".s3.amazonaws.com/" + key
}

// ManagedCourseCoverKey recognizes only this course's objects in this stage's bucket.
func ManagedCourseCoverKey(c *Course) string {
	prefix := courseCoverPrefix(c.Type, c.Id)
	filename, ok := strings.CutPrefix(c.CoverURL, CourseCoverURL(prefix))
	if !ok {
		return ""
	}
	stem, ext, ok := strings.Cut(filename, ".")
	if !ok || len(stem) != 36 || (ext != "jpeg" && ext != "png" && ext != "webp") {
		return ""
	}
	if _, err := uuid.Parse(stem); err != nil {
		return ""
	}
	return prefix + filename
}

func (repo *dynamoRepository) UpdateCourseCover(c *Course, base string) error {
	_, err := repo.svc.UpdateItem(updateCourseCoverInput(c, base))
	return putCourseError(err)
}

func updateCourseCoverInput(c *Course, base string) *dynamodb.UpdateItemInput {
	names := map[string]*string{"#revision": new("revision"), "#cover": new("coverUrl")}
	values := map[string]*dynamodb.AttributeValue{":next": {S: new(c.Revision)}}
	condition := "attribute_exists(id) AND attribute_not_exists(#revision)"
	if base != "" {
		condition = "attribute_exists(id) AND #revision = :base"
		values[":base"] = &dynamodb.AttributeValue{S: new(base)}
	}
	if c.Type == Member {
		condition += " AND #owner = :owner"
		names["#owner"] = new("owner")
		values[":owner"] = &dynamodb.AttributeValue{S: new(c.Owner)}
	}
	update := "SET #revision = :next REMOVE #cover"
	if c.CoverURL != "" {
		update = "SET #revision = :next, #cover = :cover"
		values[":cover"] = &dynamodb.AttributeValue{S: new(c.CoverURL)}
	}
	return &dynamodb.UpdateItemInput{
		TableName: new(courseTable),
		Key: map[string]*dynamodb.AttributeValue{
			"type": {S: new(string(c.Type))}, "id": {S: new(c.Id)},
		},
		ExpressionAttributeNames:  names,
		ExpressionAttributeValues: values,
		UpdateExpression:          new(update),
		ConditionExpression:       new(condition),
	}
}
