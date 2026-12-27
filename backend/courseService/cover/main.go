package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"strings"

	"github.com/aws/aws-lambda-go/lambda"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/log"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/courseService/internal/access"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
	_ "golang.org/x/image/webp"
)

const maxCoverBytes = 2 << 20
const maxEdge = 8192
const maxPixels = 16 << 20

var repository interface {
	database.UserGetter
	GetCourseForWrite(courseType, id string) (*database.Course, error)
	UpdateCourseCover(c *database.Course, base string) error
} = database.DynamoDB

var media interface {
	UploadCover(key string, data []byte, contentType string) error
	DeleteImage(key string) error
} = database.S3

func main() { lambda.Start(handler) }

func handler(ctx context.Context, event api.Request) (api.Response, error) {
	log.SetRequestId(event.RequestContext.RequestID)
	caller := api.GetUserInfo(event).Username
	if caller == "" {
		return api.Failure(errors.New(403, "Sign in to edit a course cover.", "")), nil
	}
	typ := database.CourseType(event.PathParameters["type"])
	id := event.PathParameters["id"]
	if id == "" || (typ != database.Study && typ != database.Member) {
		return api.Failure(errors.New(400, "A Reader course type and ID are required.", "")), nil
	}
	user, err := repository.GetUser(caller)
	if err != nil {
		return api.Failure(err), nil
	}
	if err := access.CheckMemberCourseWrite(user, typ); err != nil {
		return api.Failure(err), nil
	}
	canEdit := user.IsAdmin
	if typ == database.Member {
		canEdit = strings.HasPrefix(id, caller+".") && (user.IsSubscribed() || user.IsAdmin)
	}
	if !canEdit {
		return api.Failure(forbidden()), nil
	}
	course, err := repository.GetCourseForWrite(string(typ), id)
	if err != nil {
		return api.Failure(err), nil
	}

	if typ == database.Member && course.Owner != caller {
		return api.Failure(forbidden()), nil
	}

	var body struct {
		Revision  *string `json:"revision"`
		ImageData *string `json:"imageData"`
	}
	if len(event.Body) > base64.StdEncoding.EncodedLen(maxCoverBytes)+4096 {
		return api.Failure(tooLarge()), nil
	}
	if err := json.Unmarshal([]byte(event.Body), &body); err != nil || body.ImageData == nil || body.Revision == nil {
		return api.Failure(errors.New(400, "Provide a revision and base64 imageData. Use an empty imageData string to remove a cover.", "")), nil
	}
	var data []byte
	var format string
	if *body.ImageData != "" {
		data, format, err = decodeCover(*body.ImageData)
		if err != nil {
			return api.Failure(err), nil
		}
	}

	base := *body.Revision
	// Hash the base revision and image bytes so a retry after a lost response
	// produces the same revision.
	h := sha256.New()
	h.Write([]byte("course-cover\x00" + base + "\x00"))
	h.Write(data)
	next := hex.EncodeToString(h.Sum(nil)[:8])
	if course.Revision != base {
		return replayOrConflict(course, next), nil
	}
	if len(data) == 0 && course.CoverURL == "" {
		return api.Success(course), nil
	}

	oldKey := database.ManagedCourseCoverKey(course)
	var key string
	if len(data) > 0 {
		key = database.NewCourseCoverKey(course, format)
		if err := media.UploadCover(key, data, "image/"+format); err != nil {
			deleteIfPresent(key)
			return api.Failure(err), nil
		}
		course.CoverURL = database.CourseCoverURL(key)
	} else {
		course.CoverURL = ""
	}
	course.Revision = next
	if err := repository.UpdateCourseCover(course, base); err != nil {
		return recoverWrite(caller, course, base, key, oldKey, err), nil
	}
	deleteIfPresent(oldKey)
	return api.Success(course), nil
}

func forbidden() error {
	return errors.New(403, "You do not have permission to edit this course cover.", "")
}

// The first write may have succeeded even if the DynamoDB SDK reports a failed
// condition on retry. Check the row before deleting the uploaded cover.
func recoverWrite(caller string, desired *database.Course, base, key, oldKey string, writeErr error) api.Response {
	if hasCode(writeErr, 413) {
		deleteIfPresent(key)
		return api.Failure(writeErr)
	}
	current, err := repository.GetCourseForWrite(string(desired.Type), desired.Id)
	if err != nil {
		if hasCode(err, 404) && hasCode(writeErr, 409) {
			deleteIfPresent(key)
		}
		return api.Failure(err)
	}
	if current.CoverURL == desired.CoverURL {
		deleteIfPresent(oldKey)
	} else if hasCode(writeErr, 409) || current.Revision != base {
		// A changed revision rules out a delayed commit of our conditional update.
		deleteIfPresent(key)
	}
	if current.Type == database.Member && current.Owner != caller {
		return api.Failure(forbidden())
	}
	if hasCode(writeErr, 409) || current.Revision != base {
		return replayOrConflict(current, desired.Revision)
	}
	// An indeterminate write may still commit. Do not remove its object.
	log.Errorf("Unconfirmed course cover write for %s/%s, staged object %s", desired.Type, desired.Id, key)
	return api.Failure(writeErr)
}

func hasCode(err error, code int) bool {
	var failure *errors.Error
	return errors.As(err, &failure) && failure.Code == code
}

func replayOrConflict(c *database.Course, next string) api.Response {
	if c.Revision == next {
		return api.Success(c)
	}
	resp := api.Success(struct {
		Code    int              `json:"code"`
		Message string           `json:"message"`
		Course  *database.Course `json:"course"`
	}{409, "The course changed since you loaded it.", c})
	resp.StatusCode = 409
	return resp
}

func deleteIfPresent(key string) {
	if key == "" {
		return
	}
	if err := media.DeleteImage(key); err != nil {
		log.Errorf("Could not remove course cover %s: %v", key, err)
	}
}

func tooLarge() error { return errors.New(413, "The cover image must be 2 MiB or smaller.", "") }

func decodeCover(encoded string) ([]byte, string, error) {
	if len(encoded) > base64.StdEncoding.EncodedLen(maxCoverBytes) {
		return nil, "", tooLarge()
	}
	data, err := base64.StdEncoding.Strict().DecodeString(encoded)
	if err != nil {
		return nil, "", errors.New(400, "Invalid base64 image data.", "")
	}
	if len(data) > maxCoverBytes {
		return nil, "", tooLarge()
	}
	// WebP readers use the declared RIFF length to size frame buffers.
	if len(data) >= 12 && string(data[:4]) == "RIFF" && binary.LittleEndian.Uint32(data[4:8]) != uint32(len(data)-8) {
		return nil, "", errors.New(400, "The WebP container length does not match the uploaded file.", "")
	}
	config, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || (format != "png" && format != "jpeg" && format != "webp") {
		return nil, "", errors.New(400, "Choose a PNG, JPEG, or WebP image.", "")
	}
	if config.Width <= 0 || config.Height <= 0 || config.Width > maxEdge || config.Height > maxEdge || int64(config.Width)*int64(config.Height) > maxPixels {
		return nil, "", errors.New(400, "The cover must be at most 8192 pixels per side and 16 megapixels.", "")
	}
	if _, _, err := image.Decode(bytes.NewReader(data)); err != nil {
		return nil, "", errors.New(400, "The cover image is damaged or unsupported.", "")
	}
	return data, format, nil
}
