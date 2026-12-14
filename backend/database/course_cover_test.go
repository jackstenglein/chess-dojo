package database

import (
	"strings"
	"testing"
)

func TestUpdateCoverDoesNotCreateOrOverwriteUnrelatedFields(t *testing.T) {
	c := &Course{Type: Member, Id: "alice.private-course", Owner: "alice", Revision: "next"}
	legacy := updateCourseCoverInput(c, "")
	if *legacy.ConditionExpression != "attribute_exists(id) AND attribute_not_exists(#revision) AND #owner = :owner" || *legacy.UpdateExpression != "SET #revision = :next REMOVE #cover" {
		t.Fatalf("wrong legacy removal request: %v", legacy)
	}
	c.CoverURL = CourseCoverURL(NewCourseCoverKey(c, "png"))
	replace := updateCourseCoverInput(c, "current")
	if *replace.ConditionExpression != "attribute_exists(id) AND #revision = :base AND #owner = :owner" || *replace.UpdateExpression != "SET #revision = :next, #cover = :cover" || *replace.ExpressionAttributeValues[":cover"].S != c.CoverURL {
		t.Fatal("replacement did not compare revision and owner")
	}
	if got := ManagedCourseCoverKey(c); got == "" || !strings.HasSuffix(got, ".png") {
		t.Fatalf("invalid managed key %q", got)
	}
	copy := *c
	copy.Id += "different"
	if ManagedCourseCoverKey(&copy) != "" {
		t.Fatal("could delete another course's object")
	}
	for _, url := range []string{"https://another-bucket.example/cover.png", c.CoverURL + "/../../other", "data:image/png;base64,x"} {
		copy = *c
		copy.CoverURL = url
		if ManagedCourseCoverKey(&copy) != "" {
			t.Fatal("could delete untrusted cover URL")
		}
	}
}
