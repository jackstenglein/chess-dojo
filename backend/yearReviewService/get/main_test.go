package main

import "testing"

func TestValidYear(t *testing.T) {
	if !validYear("2025") {
		t.Fatal("expected 2025 to be valid")
	}
	if validYear("") {
		t.Fatal("expected empty year to be invalid")
	}
	if validYear("25") {
		t.Fatal("expected short year to be invalid")
	}
	if validYear("2025-01") {
		t.Fatal("expected non-year path value to be invalid")
	}
	if validYear("abcd") {
		t.Fatal("expected non-numeric year to be invalid")
	}
}
