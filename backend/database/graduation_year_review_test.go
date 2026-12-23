package database

import "testing"

func TestYearReviewGraduationQueryInputProjectsSummaryFields(t *testing.T) {
	input := yearReviewGraduationQueryInput("alice")
	if input.ProjectionExpression == nil {
		t.Fatal("expected a projection that drops progress and rating histories")
	}
	if got := *input.ProjectionExpression; got != "username, previousCohort, newCohort, createdAt" {
		t.Fatalf("projection = %s", got)
	}
	if input.FilterExpression != nil {
		t.Fatal("year-end cohort needs graduations after the period, so the query should not filter by date")
	}
}
