package main

import (
	"cmp"
	"fmt"
	"hash/fnv"
	"net/url"
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

// Match the JavaScript whitespace class the Reader uses for PGN.
const tagWhitespace = `\s\p{Z}\x0B\x{FEFF}`

// These match the Reader's parsing in the frontend's courseEditor/itemPgn.ts.
var (
	headerTag  = regexp.MustCompile(`^[ \t]*\[[ \t]*([^` + tagWhitespace + `\[\]"]+)[` + tagWhitespace + `]+"((?:[^"\\]|\\[^\r\n\x{2028}\x{2029}])*)"[ \t]*\][ \t]*(?:\r?\n)?`)
	tagEscapes = regexp.MustCompile(`(?:%[0-9A-F]{2})+`)
	studyKey   = regexp.MustCompile(`^\P{Cc}{1,200}$`)
)

var itemModes = []string{"read", "solve", "memorize", "lesson", "book"}

// A lesson is the game behind one course item.
type lesson struct {
	fen   string
	moves string
}

func pgnWhitespace(r rune) bool {
	return (unicode.IsSpace(r) && r != '\u0085') || r == '\uFEFF'
}

// splitPgn separates the leading header tags from the moves.
func splitPgn(pgn string) (map[string]string, string) {
	tags := map[string]string{}
	rest := strings.TrimLeftFunc(pgn, pgnWhitespace)
	for {
		tag := headerTag.FindStringSubmatch(rest)
		if tag == nil {
			return tags, rest
		}
		tags[tag[1]] = tag[2]
		rest = rest[len(tag[0]):]
	}
}

// unescapeText decodes the tag values that escapeText writes in the frontend's
// courseEditor/itemPgn.ts. It leaves invalid UTF-8 unchanged.
func unescapeText(value string) string {
	return tagEscapes.ReplaceAllStringFunc(value, func(run string) string {
		if decoded, err := url.PathUnescape(run); err == nil && utf8.ValidString(decoded) {
			return decoded
		}
		return run
	})
}

func itemKey(tags map[string]string) string {
	key := unescapeText(tags["StudyKey"])
	if !studyKey.MatchString(key) {
		return ""
	}
	return key
}

// findLesson looks up an item that allows Lesson mode. Match courseDoc.ts
// when assigning IDs. The first occurrence of a StudyKey keeps it. Duplicates
// use the module ID and either the game's index or a hash of its PGN.
func findLesson(course *database.Course, id string) (*lesson, bool) {
	type item struct {
		chapter  int
		tags     map[string]string
		moves    string
		key      string
		fallback string
	}
	var items []*item
	for c, chapter := range course.Chapters {
		if chapter == nil {
			continue
		}
		for m, module := range chapter.Modules {
			if module == nil {
				continue
			}
			moduleKey := cmp.Or(module.Id, fmt.Sprintf("c%d-m%d", c, m))
			n := 0
			for _, pgn := range module.Pgns {
				if strings.TrimLeftFunc(pgn, pgnWhitespace) == "" {
					continue
				}
				tags, moves := splitPgn(pgn)
				fallback := fmt.Sprintf("%s/%d", moduleKey, n)
				if course.ItemsKeyed {
					hash := fnv.New32a()
					hash.Write([]byte(pgn))
					fallback = fmt.Sprintf("%s/x%08x", moduleKey, hash.Sum32())
				}
				items = append(items, &item{c, tags, moves, itemKey(tags), fallback})
				n++
			}
		}
	}

	ids := map[string]*item{}
	for _, it := range items {
		if it.key != "" && ids[it.key] == nil {
			ids[it.key] = it
		}
	}
	for _, it := range items {
		if it.key != "" && ids[it.key] == it {
			continue
		}
		wanted := it.fallback
		for k := 2; ids[wanted] != nil; k++ {
			wanted = fmt.Sprintf("%s~%d", it.fallback, k)
		}
		ids[wanted] = it
	}

	found := ids[id]
	if found == nil {
		return nil, false
	}
	// Any game can carry the settings of all sections. The first valid tag wins.
	var section sectionSettings
	for _, it := range items {
		if sections, ok := decodeSections(it.tags["StudySectionSettings"]); ok {
			section = sections[sectionIds(course)[found.chapter]]
			break
		}
	}
	if openingMode(found.tags, section, course) != "lesson" &&
		!slices.Contains(offeredModes(found.tags, section, course), "lesson") {
		return nil, false
	}
	return &lesson{fen: found.tags["FEN"], moves: found.moves}, true
}

// asks checks that the question exists in the PGN and that each reported
// move is legal at that position.
func (l *lesson) asks(turn *database.LessonTurn) bool {
	b, ok := newBoard(cmp.Or(l.fen, startFen))
	if !ok {
		return false
	}
	// Several variations can start with the same move, so follow all of them.
	at := []*node{parseMoves(l.moves)}
	for _, move := range pathMoves(turn) {
		var next []*node
		for _, parent := range at {
			for _, child := range parent.next {
				if b.matches(child.san, move) {
					next = append(next, child)
				}
			}
		}
		if len(next) == 0 {
			return false
		}
		b.play(move)
		at = next
	}
	if !slices.ContainsFunc(at, func(n *node) bool { return len(n.next) > 0 }) {
		return false
	}
	for _, move := range turn.Wrong {
		if !b.canPlay(move) {
			return false
		}
	}
	return turn.Answer == nil || b.canPlay(turn.Answer.Move)
}
