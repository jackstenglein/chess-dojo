package database

import (
	"github.com/aws/aws-sdk-go/aws"
	"github.com/aws/aws-sdk-go/service/dynamodb"
	"github.com/aws/aws-sdk-go/service/dynamodb/dynamodbattribute"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
)

// LectureClass is a LECTURE item in the live-classes table.
type LectureClass struct {
	Type            string   `dynamodbav:"type" json:"type"`
	Id              string   `dynamodbav:"id" json:"id"`
	Name            string   `dynamodbav:"name" json:"name"`
	CohortRange     string   `dynamodbav:"cohortRange" json:"cohortRange"`
	Tags            []string `dynamodbav:"tags" json:"tags"`
	Teacher         string   `dynamodbav:"teacher" json:"teacher"`
	Description     string   `dynamodbav:"description" json:"description"`
	ImageUrl        string   `dynamodbav:"imageUrl" json:"imageUrl"`
	CourseId        string   `dynamodbav:"courseId,omitempty" json:"courseId,omitempty"`
	GoogleMeetNames []string `dynamodbav:"googleMeetNames,omitempty" json:"googleMeetNames,omitempty"`
	GoogleMeetIds   []string `dynamodbav:"googleMeetIds,omitempty" json:"googleMeetIds,omitempty"`
	AwsS3Folder     string   `dynamodbav:"awsS3Folder,omitempty" json:"awsS3Folder,omitempty"`
	PlaylistId      string   `dynamodbav:"playlistId,omitempty" json:"playlistId,omitempty"`
}

type GameReviewCohort struct {
	// The primary key of the DynamoDB table. Always GAME_REVIEW_COHORT.
	Type string `dynamodbav:"type" json:"type"`
	// The id of the game review cohort.
	Id string `dynamodbav:"id" json:"id"`
	// The name of the game review cohort.
	Name string `dynamodbav:"name" json:"name"`
	// The Discord channel id for this cohort.
	DiscordChannelId string `dynamodbav:"discordChannelId" json:"discordChannelId"`
	// The members of this cohort.
	Members map[string]GameReviewCohortMember `dynamodbav:"members" json:"members"`
	// Optional Dojo usernames of senseis to include on the cohort's group scoreboard.
	Senseis []string `dynamodbav:"senseis,omitempty" json:"senseis,omitempty"`
	// The id of the calendar event for the peer review session.
	PeerReviewEventId string `dynamodbav:"peerReviewEventId" json:"peerReviewEventId"`
	// The peer review event. Output only, will not be saved to the database.
	PeerReviewEvent Event `dynamodbav:"-" json:"peerReviewEvent"`
	// The id of the calendar event for the sensei review session
	SenseiReviewEventId string `dynamodbav:"senseiReviewEventId" json:"senseiReviewEventId"`
	// The sensei review event. Output only, will not be saved to the database.
	SenseiReviewEvent Event `dynamodbav:"-" json:"senseiReviewEvent"`
	// The date the queue order of a member was last reset.
	QueueLastResetAt string `dynamodbav:"queueLastResetAt" json:"queueLastResetAt"`
}

type GameReviewCohortMember struct {
	// The username of the member.
	Username string `dynamodbav:"username" json:"username"`
	// The display name of the member.
	DisplayName string `dynamodbav:"displayName" json:"displayName"`
	// The date the member joined the queue.
	QueueDate string `dynamodbav:"queueDate" json:"queueDate"`
}

func (repo *dynamoRepository) GetGameReviewCohort(id string) (*GameReviewCohort, error) {
	input := dynamodb.GetItemInput{
		Key: map[string]*dynamodb.AttributeValue{
			"type": {S: new("GAME_REVIEW_COHORT")},
			"id":   {S: new(id)},
		},
		TableName: new(liveClassesTable),
	}
	var output GameReviewCohort
	err := repo.getItem(&input, &output)
	return &output, err
}

// UpsertLectureClass creates or updates the catalogue fields of a LECTURE class.
// Existing recordings are left unchanged.
func (repo *dynamoRepository) UpsertLectureClass(course *Course) error {
	if course == nil || course.LiveClassId == "" {
		return nil
	}
	item := LectureClass{
		Type:            "LECTURE",
		Id:              course.LiveClassId,
		Name:            course.Name,
		CohortRange:     course.CohortRange,
		Tags:            course.Tags,
		Teacher:         course.Teacher,
		Description:     course.Description,
		ImageUrl:        course.ImageUrl,
		CourseId:        course.Id,
		GoogleMeetNames: course.GoogleMeetNames,
		GoogleMeetIds:   course.GoogleMeetIds,
		AwsS3Folder:     course.AwsS3Folder,
		PlaylistId:      course.PlaylistId,
	}
	values, err := dynamodbattribute.MarshalMap(item)
	if err != nil {
		return errors.New(500, "Temporary server error", "Unable to marshal lecture class")
	}
	emptyList := &dynamodb.AttributeValue{L: []*dynamodb.AttributeValue{}}
	emptyString := &dynamodb.AttributeValue{S: aws.String("")}
	attr := func(name string, fallback *dynamodb.AttributeValue) *dynamodb.AttributeValue {
		if values[name] != nil {
			return values[name]
		}
		return fallback
	}
	_, err = repo.svc.UpdateItem(&dynamodb.UpdateItemInput{
		TableName: aws.String(liveClassesTable),
		Key: map[string]*dynamodb.AttributeValue{
			"type": {S: aws.String("LECTURE")},
			"id":   {S: aws.String(course.LiveClassId)},
		},
		UpdateExpression: aws.String("SET #name = :name, cohortRange = :cohortRange, tags = :tags, teacher = :teacher, description = :description, imageUrl = :imageUrl, courseId = :courseId, googleMeetNames = :googleMeetNames, googleMeetIds = :googleMeetIds, awsS3Folder = :awsS3Folder, playlistId = :playlistId, recordings = if_not_exists(recordings, :empty)"),
		ExpressionAttributeNames: map[string]*string{
			"#name": aws.String("name"),
		},
		ExpressionAttributeValues: map[string]*dynamodb.AttributeValue{
			":name":            attr("name", emptyString),
			":cohortRange":     attr("cohortRange", emptyString),
			":tags":            attr("tags", emptyList),
			":teacher":         attr("teacher", emptyString),
			":description":     attr("description", emptyString),
			":imageUrl":        attr("imageUrl", emptyString),
			":courseId":        attr("courseId", emptyString),
			":googleMeetNames": attr("googleMeetNames", emptyList),
			":googleMeetIds":   attr("googleMeetIds", emptyList),
			":awsS3Folder":     attr("awsS3Folder", emptyString),
			":playlistId":      attr("playlistId", emptyString),
			":empty":           emptyList,
		},
	})
	if err != nil {
		return errors.New(500, "Temporary server error", err.Error())
	}
	return nil
}
