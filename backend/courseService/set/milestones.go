package main

import (
	"fmt"
	"net/url"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf16"
	"unicode/utf8"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

// HTML maxLength and the editor measure decoded text in UTF-16 code units.
const milestoneTextLimit = 2000

// Match the JavaScript whitespace class the editor uses for PGN.
const tagWhitespace = `\s\p{Z}\x0B\x{FEFF}`

var (
	// Like the Reader, match adjacent PGN header tags on one line.
	milestoneHeader  = regexp.MustCompile(`^[ \t]*\[[ \t]*([^` + tagWhitespace + `\[\]"]+)[` + tagWhitespace + `]+"((?:[^"\\]|\\[^\r\n\x{2028}\x{2029}])*)"[ \t]*\][ \t]*(?:\r?\n)?`)
	milestoneEscapes = regexp.MustCompile(`(?:%[0-9A-F]{2})+`)
)

func pgnWhitespace(r rune) bool {
	return (unicode.IsSpace(r) && r != '\u0085') || r == '\uFEFF'
}

func countMilestones(course *database.Course) int {
	if course.MilestoneMode != "chapter" && course.MilestoneMode != "section" {
		return 0
	}
	count := 0
	for _, chapter := range course.Chapters {
		if chapter == nil {
			continue
		}
	section:
		for _, module := range chapter.Modules {
			if module == nil {
				continue
			}
			for _, pgn := range module.Pgns {
				if strings.TrimLeftFunc(pgn, pgnWhitespace) == "" {
					continue
				}
				count++
				if course.MilestoneMode == "section" {
					break section
				}
			}
		}
	}
	return count
}

func checkMilestones(course *database.Course) error {
	switch course.MilestoneMode {
	case "", "off", "chapter", "section":
	default:
		return invalidField("milestoneMode", "must be empty, off, chapter or section")
	}
	for i, chapter := range course.Chapters {
		if chapter == nil {
			continue
		}
		if tooLongMilestone(chapter.MilestoneDescription) {
			return milestoneLengthError(fmt.Sprintf("chapters[%d].milestoneDescription", i))
		}
		if tooLongMilestone(chapter.MilestoneTasks) {
			return milestoneLengthError(fmt.Sprintf("chapters[%d].milestoneTasks", i))
		}
		for j, module := range chapter.Modules {
			if module == nil {
				continue
			}
			for k, pgn := range module.Pgns {
				if field := oversizedMilestoneTag(pgn); field != "" {
					return milestoneLengthError(fmt.Sprintf("chapters[%d].modules[%d].pgns[%d].%s", i, j, k, field))
				}
			}
		}
	}
	return nil
}

func milestoneLengthError(field string) error {
	return invalidField(field, fmt.Sprintf("must have at most %d characters", milestoneTextLimit))
}

func tooLongMilestone(text string) bool {
	if len(text) <= milestoneTextLimit {
		return false
	}
	var units int
	for _, r := range text {
		units += utf16.RuneLen(r)
		if units > milestoneTextLimit {
			return true
		}
	}
	return false
}

func oversizedMilestoneTag(pgn string) string {
	if len(pgn) <= milestoneTextLimit || !strings.Contains(pgn, "StudyMilestone") {
		return ""
	}
	pgn = strings.TrimLeftFunc(pgn, pgnWhitespace)
	var description, tasks string
	for {
		tag := milestoneHeader.FindStringSubmatch(pgn)
		if tag == nil {
			break
		}
		switch tag[1] {
		case "StudyMilestoneDescription":
			description = tag[2]
		case "StudyMilestoneTasks":
			tasks = tag[2]
		}
		pgn = pgn[len(tag[0]):]
	}
	// The Reader decodes percent escapes only for valid UTF-8. It displays
	// malformed sequences as typed.
	tooLongTag := func(text string) bool {
		if len(text) <= milestoneTextLimit {
			return false
		}
		return tooLongMilestone(milestoneEscapes.ReplaceAllStringFunc(text, func(run string) string {
			decoded, err := url.PathUnescape(run)
			if err == nil && utf8.ValidString(decoded) {
				return decoded
			}
			return run
		}))
	}
	if tooLongTag(description) {
		return "StudyMilestoneDescription"
	}
	if tooLongTag(tasks) {
		return "StudyMilestoneTasks"
	}
	return ""
}
