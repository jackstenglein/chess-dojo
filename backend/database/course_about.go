package database

import (
	"net/url"
	"slices"
	"strconv"
	"strings"
	"unicode"
)

var CourseAboutKeys = []string{"introduction", "steps", "whenToCheck", "outcomes", "references"}

// ValidCourseSourceURL accepts absolute HTTP(S) links without user credentials.
func ValidCourseSourceURL(value string) bool {
	u, err := url.Parse(value)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Hostname() == "" || u.User != nil || strings.ContainsRune(value, '\\') || strings.IndexFunc(value, unicode.IsSpace) >= 0 {
		return false
	}
	if u.Port() != "" {
		if _, err := strconv.ParseUint(u.Port(), 10, 16); err != nil {
			return false
		}
	}
	return true
}

func trimmedAnswers(items []string) []string {
	var out []string
	for _, s := range items {
		if s = strings.TrimSpace(s); s != "" {
			out = append(out, s)
		}
	}
	return out
}

func (f CourseAboutField) HasAttribution() bool {
	return f.Author != "" || f.SourceLabel != "" || f.SourceURL != ""
}

// Canonical preserves custom order and hidden or renamed questions even without
// answers. It returns nil for an unanswered guide with all defaults.
func (a *CourseAbout) Canonical() *CourseAbout {
	if a == nil {
		return nil
	}
	fields := make(CourseAbout, 0, len(CourseAboutKeys))
	seen := make(map[string]bool, len(CourseAboutKeys))
	meaningful := false
	for _, f := range *a {
		if !slices.Contains(CourseAboutKeys, f.Key) || seen[f.Key] {
			continue
		}
		seen[f.Key] = true
		f.Title = strings.TrimSpace(f.Title)
		f.Text = strings.TrimSpace(f.Text)
		f.Author = strings.TrimSpace(f.Author)
		f.SourceLabel = strings.TrimSpace(f.SourceLabel)
		f.SourceURL = strings.TrimSpace(f.SourceURL)
		f.Steps = trimmedAnswers(f.Steps)
		f.Outcomes = trimmedAnswers(f.Outcomes)
		var refs []CourseReference
		for _, r := range f.References {
			r.Label = strings.TrimSpace(r.Label)
			r.URL = strings.TrimSpace(r.URL)
			if r.Label != "" || r.URL != "" {
				refs = append(refs, r)
			}
		}
		f.References = refs
		meaningful = meaningful || f.Title != "" || f.Hidden || f.Text != "" || f.HasAttribution() ||
			len(f.Steps) > 0 || len(f.Outcomes) > 0 || len(refs) > 0
		fields = append(fields, f)
	}
	for _, key := range CourseAboutKeys {
		if !seen[key] {
			fields = append(fields, CourseAboutField{Key: key})
		}
	}
	if i := slices.IndexFunc(fields, func(f CourseAboutField) bool { return f.Key == "introduction" }); i > 0 {
		first := fields[i]
		copy(fields[1:i+1], fields[:i])
		fields[0] = first
	}
	for i, f := range fields {
		if meaningful || f.Key != CourseAboutKeys[i] {
			return &fields
		}
	}
	return nil
}
