package main

import (
	"cmp"
	"encoding/json"
	"fmt"
	"slices"
	"strings"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

const sectionsVersion = 1

// The older StudyOfferedModes tag can name only these modes.
var olderModes = []string{"read", "solve", "book"}

// sectionSettings holds the modes a section sets for its items. An empty opening
// mode or a nil list inherits the course setting. An empty list offers nothing.
type sectionSettings struct {
	opening string
	offered []string
}

// openingMode checks the item first, then its section, then the course.
func openingMode(tags map[string]string, section sectionSettings, course *database.Course) string {
	if mode := strings.ToLower(tags["StudyMode"]); slices.Contains(itemModes, mode) {
		return mode
	}
	return cmp.Or(section.opening, course.DefaultMode)
}

// Match chapterModes in itemPgn.ts. A nil list inherits the next default.
// An empty list allows only the opening mode.
func offeredModes(tags map[string]string, section sectionSettings, course *database.Course) []string {
	if modes := parseModes(tags["StudyAllowedModes"], itemModes, "none"); modes != nil {
		return modes
	}
	if modes := parseModes(tags["StudyOfferedModes"], olderModes, "own"); modes != nil {
		return modes
	}
	if section.offered != nil {
		return section.offered
	}
	return course.OfferedModes
}

// parseModes returns an empty list for the explicit opt-out token and nil
// when it recognizes neither a mode nor the token.
func parseModes(value string, known []string, none string) []string {
	names := strings.FieldsFunc(strings.ToLower(value), func(r rune) bool {
		return r == ',' || pgnWhitespace(r)
	})
	modes := pickModes(known, names)
	if len(modes) == 0 && !slices.Contains(names, none) {
		return nil
	}
	return modes
}

// pickModes returns the known modes in names. The result is never nil.
func pickModes(known, names []string) []string {
	modes := []string{}
	for _, mode := range known {
		if slices.Contains(names, mode) {
			modes = append(modes, mode)
		}
	}
	return modes
}

// decodeSections reads a StudySectionSettings value into settings by section ID,
// like the frontend's courseEditor/sectionSettings.ts. It reports false for an
// invalid value. A newer version is valid but has no settings this code can read.
func decodeSections(value string) (map[string]sectionSettings, bool) {
	// Decode into maps because struct fields would also match keys in another case.
	var data any
	if err := json.Unmarshal([]byte(unescapeText(value)), &data); err != nil {
		return nil, false
	}
	root, _ := data.(map[string]any)
	version, _ := root["v"].(float64)
	if version > sectionsVersion {
		return nil, true
	}
	entries, ok := root["s"].(map[string]any)
	if !ok || version != sectionsVersion {
		return nil, false
	}

	sections := map[string]sectionSettings{}
	for id, entry := range entries {
		fields, _ := entry.(map[string]any)
		var settings sectionSettings
		if mode, _ := fields["m"].(string); slices.Contains(itemModes, mode) {
			settings.opening = mode
		}
		if list, ok := fields["o"].(string); ok {
			modes := pickModes(itemModes, strings.Split(list, ","))
			// Only an empty string means that no other mode is offered.
			if len(modes) > 0 || list == "" {
				settings.offered = modes
			}
		}
		sections[id] = settings
	}
	return sections, true
}

// sectionIds returns the section ID of every chapter, like sectionIds in the
// frontend's courseEditor/courseDoc.ts. A nil chapter also takes an ID.
func sectionIds(course *database.Course) []string {
	taken := map[string]bool{}
	ids := make([]string, len(course.Chapters))
	for c, chapter := range course.Chapters {
		wanted := fmt.Sprintf("c%d", c)
		if chapter != nil {
			for _, module := range chapter.Modules {
				if module != nil && module.Id != "" {
					wanted = module.Id
					break
				}
			}
		}
		id := wanted
		for k := 2; taken[id]; k++ {
			id = fmt.Sprintf("%s~%d", wanted, k)
		}
		taken[id] = true
		ids[c] = id
	}
	return ids
}
