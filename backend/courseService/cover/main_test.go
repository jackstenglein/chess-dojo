package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"image"
	"image/jpeg"
	"image/png"
	"strings"
	"testing"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/api"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/courseService/coursetest"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

func pngData(t *testing.T, w, h int) []byte {
	t.Helper()
	var b bytes.Buffer
	if err := png.Encode(&b, image.NewGray(image.Rect(0, 0, w, h))); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

func TestCoverValidation(t *testing.T) {
	var jpegBuf bytes.Buffer
	if err := jpeg.Encode(&jpegBuf, image.NewGray(image.Rect(0, 0, 2, 2)), nil); err != nil {
		t.Fatal(err)
	}
	pngBytes := pngData(t, 2, 2)
	for _, tc := range []struct{ name, encoded, format string }{
		{"PNG", base64.StdEncoding.EncodeToString(pngBytes), "png"},
		{"JPEG", base64.StdEncoding.EncodeToString(jpegBuf.Bytes()), "jpeg"},
		{"WebP", "UklGRiQAAABXRUJQVlA4IBgAAABQAQCdASoCAAIAAgA0JaQABHQAAP5oAAA=", "webp"},
		{"truncated PNG", base64.StdEncoding.EncodeToString(pngBytes[:len(pngBytes)-10]), ""},
		{"incorrect WebP file length", "UklGRigAAABXRUJQVlA4IBgAAABQAQCdASoCAAIAAgA0JaQABHQAAP5oAAA=", ""},
		{"truncated WebP", "UklGRiQAAABXRUJQVlA4IBgAAABQAQCdASoCAAIAAgA0JaQA", ""},
		{"oversized", base64.StdEncoding.EncodeToString(make([]byte, 2*1024*1024+1)), ""},
		{"long edge", base64.StdEncoding.EncodeToString(pngData(t, 8193, 1)), ""},
		{"unknown format", base64.StdEncoding.EncodeToString([]byte("<svg/>")), ""},
		{"malformed base64", "!!!!", ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			data, format, err := decodeCover(tc.encoded)
			if tc.format == "" {
				if err == nil {
					t.Fatal("accepted invalid cover")
				}
				return
			}
			if err != nil || format != tc.format || len(data) == 0 {
				t.Fatalf("decoded %s, %v", format, err)
			}
		})
	}
}

type mediaStub struct {
	objects   map[string][]byte
	uploadErr error
}

func (m *mediaStub) UploadCover(key string, b []byte, mediaType string) error {
	if m.uploadErr != nil {
		return m.uploadErr
	}
	m.objects[key] = b
	return nil
}

func (m *mediaStub) DeleteImage(key string) error { delete(m.objects, key); return nil }

type coverRepo struct {
	*coursetest.Repository
	beforeUpdate   func()
	afterCommitErr error
}

func (r *coverRepo) UpdateCourseCover(c *database.Course, base string) error {
	if r.beforeUpdate != nil {
		r.beforeUpdate()
	}
	stored, ok := r.Stored(string(c.Type), c.Id)
	if !ok || stored.Revision != base || (c.Type == database.Member && c.Owner != stored.Owner) {
		return errors.New(409, "conflict", "")
	}
	if r.PutErr != nil {
		return r.PutErr
	}
	stored.CoverURL = c.CoverURL
	stored.Revision = c.Revision
	r.Store(stored)
	return r.afterCommitErr
}

func setupCover(t *testing.T) (*coverRepo, *mediaStub) {
	t.Helper()
	t.Setenv("memberCourses", "subscribers")
	r := &coverRepo{Repository: coursetest.NewRepository()}
	m := &mediaStub{objects: map[string][]byte{}}
	oldRepo, oldMedia := repository, media
	repository, media = r, m
	t.Cleanup(func() { repository, media = oldRepo, oldMedia })
	r.Users["admin"] = database.User{Username: "admin", IsAdmin: true}
	r.Users["alice"] = database.User{Username: "alice", SubscriptionStatus: database.SubscriptionStatus_Subscribed}
	r.Users["bob"] = database.User{Username: "bob", SubscriptionStatus: database.SubscriptionStatus_Subscribed}
	r.Users["free"] = database.User{Username: "free"}
	return r, m
}

func put(t *testing.T, user string, course database.Course, base, encoded string) api.Response {
	t.Helper()
	req := coursetest.Request(user)
	req.PathParameters = map[string]string{"type": string(course.Type), "id": course.Id}
	b, err := json.Marshal(map[string]string{"revision": base, "imageData": encoded})
	if err != nil {
		t.Fatal(err)
	}
	req.Body = string(b)
	resp, err := handler(t.Context(), req)
	if err != nil {
		t.Fatal(err)
	}
	return resp
}

func TestCoverPermissions(t *testing.T) {
	for _, tc := range []struct {
		caller, owner, id string
		kind              database.CourseType
		status            int
	}{
		{"", "alice", "alice.owned-id", database.Member, 403}, {"alice", "admin", "course", database.Study, 403},
		{"bob", "alice", "alice.owned-id", database.Member, 403}, {"admin", "alice", "alice.owned-id", database.Member, 403},
		{"alice", "bob", "alice.owned-id", database.Member, 403}, {"free", "free", "free.owned-id", database.Member, 403},
		{"admin", "admin", "course", database.Opening, 400}, {"alice", "alice", "alice.owned-id", database.Member, 200},
		{"admin", "admin", "course", database.Study, 200},
	} {
		t.Run(tc.caller+"/"+string(tc.kind)+"/"+tc.owner, func(t *testing.T) {
			r, m := setupCover(t)
			c := database.Course{Type: tc.kind, Id: tc.id, Owner: tc.owner}
			r.Store(c)
			resp := put(t, tc.caller, c, "", base64.StdEncoding.EncodeToString(pngData(t, 2, 2)))
			if resp.StatusCode != tc.status || (tc.status != 200 && len(m.objects) > 0) {
				t.Fatalf("status %d, uploads %d", resp.StatusCode, len(m.objects))
			}
		})
	}
}

func TestMemberCoversClosed(t *testing.T) {
	image := base64.StdEncoding.EncodeToString(pngData(t, 2, 2))
	for _, tc := range []struct {
		name, caller, data string
		status             int
	}{
		{"subscriber upload", "alice", image, 403},
		{"subscriber remove", "alice", "", 403},
		{"admin upload", "admin", image, 200},
		{"admin remove", "admin", "", 200},
	} {
		t.Run(tc.name, func(t *testing.T) {
			r, m := setupCover(t)
			t.Setenv("memberCourses", "admins")
			c := database.Course{Type: database.Member, Owner: tc.caller, Id: tc.caller + ".owned-id", CoverURL: "old"}
			r.Store(c)
			resp := put(t, tc.caller, c, "", tc.data)
			coursetest.CheckResponse(t, resp, coursetest.Want{Status: tc.status, MessageIncludes: "admins"})
			got, _ := r.Stored("MEMBER", c.Id)
			if tc.status == 403 && (len(m.objects) != 0 || got.CoverURL != c.CoverURL || got.Revision != c.Revision) {
				t.Fatal("a refused cover change modified the course or uploaded an image")
			}
		})
	}
}

func TestUploadReplaceRemoveAndConflict(t *testing.T) {
	r, m := setupCover(t)
	c := database.Course{Type: database.Member, Owner: "alice", Id: "alice.owned-id", Name: "Untouched", ImageUrl: "https://example.com/catalogue.png"}
	r.Store(c)
	upload := func(base, b string) database.Course {
		t.Helper()
		resp := put(t, "alice", c, base, b)
		if resp.StatusCode != 200 {
			t.Fatalf("status %d", resp.StatusCode)
		}
		var got database.Course
		if err := json.Unmarshal([]byte(resp.Body), &got); err != nil {
			t.Fatal(err)
		}
		if rgot, _ := r.Stored("MEMBER", c.Id); got.Revision == "" || got.Revision != rgot.Revision || got.CoverURL != rgot.CoverURL || got.Name != c.Name || got.ImageUrl != c.ImageUrl {
			t.Fatal("invalid stored/returned revision or metadata")
		}
		return got
	}
	a := upload("", base64.StdEncoding.EncodeToString(pngData(t, 2, 2)))
	if !strings.HasPrefix(a.CoverURL, "https://") || len(m.objects) != 1 {
		t.Fatal("missing cover")
	}
	b := upload(a.Revision, base64.StdEncoding.EncodeToString(pngData(t, 3, 2)))
	if a.CoverURL == b.CoverURL || a.Revision == b.Revision || len(m.objects) != 1 {
		t.Fatal("replacement failed or previous object retained")
	}
	stale := put(t, "alice", c, a.Revision, "")
	var conflict struct{ Course database.Course }
	if json.Unmarshal([]byte(stale.Body), &conflict) != nil || stale.StatusCode != 409 || conflict.Course.CoverURL != b.CoverURL {
		t.Fatal("stale request received no revision conflict")
	}
	for _, code := range []int{409, 413} {
		r.PutErr = errors.New(code, "write failed", "")
		resp := put(t, "alice", c, b.Revision, base64.StdEncoding.EncodeToString(pngData(t, 4, 2)))
		if resp.StatusCode != code || len(m.objects) != 1 {
			t.Fatal("failed write changed cover or leaked staged object")
		}
		r.PutErr = nil
	}
	m.uploadErr = errors.New(500, "write failed", "")
	if put(t, "alice", c, b.Revision, base64.StdEncoding.EncodeToString(pngData(t, 5, 2))).StatusCode != 500 {
		t.Fatal("upload failure lost")
	}
	m.uploadErr = nil
	if removed := upload(b.Revision, ""); removed.CoverURL != "" || len(m.objects) != 0 {
		t.Fatal("removal failed")
	}
}

func TestCommittedCoverSurvivesLostWriteResponse(t *testing.T) {
	for _, code := range []int{409, 500} {
		t.Run(fmt.Sprint(code), func(t *testing.T) {
			r, m := setupCover(t)
			c := database.Course{Type: database.Member, Owner: "alice", Id: "alice.owned-id"}
			r.Store(c)
			r.afterCommitErr = errors.New(code, "retry or lost response", "")
			encoded := base64.StdEncoding.EncodeToString(pngData(t, 2, 2))
			for range 2 {
				resp := put(t, "alice", c, "", encoded)
				current, _ := r.Stored("MEMBER", c.Id)
				if resp.StatusCode != 200 || current.CoverURL == "" || len(m.objects[database.ManagedCourseCoverKey(&current)]) == 0 || len(m.objects) != 1 {
					t.Fatal("committed image missing after retry")
				}
			}
		})
	}
}

func TestCoverPermissionRecheckedAfterOwnerChange(t *testing.T) {
	r, m := setupCover(t)
	c := database.Course{Type: database.Member, Owner: "alice", Id: "alice.owned-id"}
	r.Store(c)
	r.beforeUpdate = func() { c.Owner = "bob"; r.Store(c) }
	resp := put(t, "alice", c, "", base64.StdEncoding.EncodeToString(pngData(t, 2, 2)))
	if resp.StatusCode != 403 || strings.Contains(resp.Body, "bob") || len(m.objects) != 0 {
		t.Fatal("owner changed during cover update")
	}
}

func TestMalformedRequestCannotRemoveCover(t *testing.T) {
	r, _ := setupCover(t)
	c := database.Course{Type: database.Study, Id: "course", Owner: "admin", Revision: "base"}
	c.CoverURL = database.CourseCoverURL(database.NewCourseCoverKey(&c, "jpeg"))
	r.Store(c)
	req := coursetest.Request("admin")
	req.PathParameters = map[string]string{"type": "STUDY", "id": "course"}
	for _, body := range []string{`{}`, `{"revision":"base","imageData":null}`, `{"imageData":""}`, `{"revision":"base","coverUrl":"https://other.example/file.png"}`} {
		req.Body = body
		resp, err := handler(t.Context(), req)
		if err != nil || resp.StatusCode != 400 {
			t.Fatal("accepted invalid upload")
		}
		if current, _ := r.Stored("STUDY", "course"); current.CoverURL != c.CoverURL || current.Revision != c.Revision {
			t.Fatal("invalid payload changed course")
		}
	}
}
