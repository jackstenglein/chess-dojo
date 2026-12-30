package database

import (
	"testing"
)

func TestTimelineYearReviewQueryInput(t *testing.T) {
	input, err := timelineYearReviewQueryInput("alice", "2025-01-01", "2025-12-31")
	if err != nil {
		t.Fatalf("timelineYearReviewQueryInput error: %v", err)
	}
	if input.FilterExpression == nil || *input.FilterExpression == "" {
		t.Fatal("expected a date filter so edited activity dates stay in range")
	}
	if input.ProjectionExpression == nil {
		t.Fatal("expected a projection that drops comments and reactions")
	}
	if got := *input.ExpressionAttributeValues[":endExclusive"].S; got != "2026-01-01" {
		t.Fatalf("endExclusive = %s; want 2026-01-01", got)
	}
	if _, ok := input.ExpressionAttributeNames["#date"]; !ok {
		t.Fatal("expected date to be aliased because it is a reserved word")
	}
}

func TestTimelineYearReviewQueryInputRejectsBadDates(t *testing.T) {
	if _, err := timelineYearReviewQueryInput("alice", "2025-01-01", "2025-13-01"); err == nil {
		t.Fatal("expected invalid endDate to fail")
	}
	if _, err := timelineYearReviewQueryInput("alice", "25-01-01", "2025-12-31"); err == nil {
		t.Fatal("expected invalid startDate to fail")
	}
}

func TestExclusiveDateAfter(t *testing.T) {
	got, err := exclusiveDateAfter("2025-12-31")
	if err != nil {
		t.Fatalf("exclusiveDateAfter error: %v", err)
	}
	if got != "2026-01-01" {
		t.Fatalf("exclusiveDateAfter = %s; want 2026-01-01", got)
	}
}
