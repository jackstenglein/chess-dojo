package main

import (
	"strings"
	"testing"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

func turnAt(path string) *database.LessonTurn { return &database.LessonTurn{Path: path} }

func TestAsks(t *testing.T) {
	const annotated = `{Start here; play (slowly).} {[%cal Bg1f3]} 1. e4 $1 {[%dojoHint Take %7B1. d4%7D] Central.}
(1. d4 {Try this.} d5 (1... Nf6 2. c4) 2. c4 (2. Nf3 Nf6)) (1. d4 g6 2. e4) ; 1. c4 is another game
1... e5 {Now develop.} 2.Nf3!? Nc6 3. Bb5+? a6 *`
	const castling = `1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 d6 6. Bg5 Be6 7. Nbd2 Qd7 8. a3 0-0-0 9. b4 1/2-1/2`

	for name, tc := range map[string]struct {
		fen, moves, path string
		want             bool
	}{
		"Start":                    {moves: annotated, want: true},
		"MainLine":                 {moves: annotated, path: "e2e4 e7e5", want: true},
		"AfterComments":            {moves: annotated, path: "e2e4 e7e5 g1f3 b8c6", want: true},
		"Variation":                {moves: annotated, path: "d2d4 d7d5", want: true},
		"NestedVariation":          {moves: annotated, path: "d2d4 g8f6", want: true},
		"SecondNestedVariation":    {moves: annotated, path: "d2d4 d7d5 g1f3", want: true},
		"VariationWithSameStart":   {moves: annotated, path: "d2d4 g7g6", want: true},
		"MoveInAComment":           {moves: annotated, path: "c2c4"},
		"AnotherMove":              {moves: annotated, path: "a2a3"},
		"MixedLines":               {moves: annotated, path: "e2e4 d7d5"},
		"EndOfTheGame":             {moves: annotated, path: "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6"},
		"EndOfAVariation":          {moves: annotated, path: "d2d4 g8f6 c2c4"},
		"WrongOrigin":              {moves: annotated, path: "e2e4 e7e5 b1f3"},
		"NoMoves":                  {moves: "{Welcome} *"},
		"Castling":                 {moves: castling, path: "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1 g8f6", want: true},
		"CastlingMovesTheRook":     {moves: castling + "\n(9. Re1 Rhe8 10. h3)", path: "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1 g8f6 d2d3 d7d6 c1g5 c8e6 b1d2 d8d7 a2a3 e8c8 f1e1 h8e8", want: true},
		"CastlingIsNotAKingStep":   {moves: castling, path: "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1f1"},
		"EnPassant":                {moves: "1. e4 a6 2. e5 d5 3. exd6 cxd6 4. d4 *", path: "e2e4 a7a6 e4e5 d7d5 e5d6 c7d6", want: true},
		"Disambiguation":           {fen: "4k3/8/8/8/8/8/4K3/R6R w - - 0 1", moves: "1. Rad1 Ke7 2. Rhe1 *", path: "a1d1 e8e7", want: true},
		"WrongRook":                {fen: "4k3/8/8/8/8/8/4K3/R6R w - - 0 1", moves: "1. Rad1 Ke7 2. Rhe1 *", path: "h1d1 e8e7"},
		"BlockedPiece":             {fen: "4k3/8/8/8/8/8/8/R1R1K3 w - - 0 1", moves: "1. Rd1 Ke7 2. Kf2 *", path: "a1d1 e8e7"},
		"Promotion":                {fen: "8/P6k/8/8/8/8/8/K7 w - - 0 1", moves: "1. a8=Q Kg7 2. Qb7+ *", path: "a7a8q h7g7", want: true},
		"AnotherPromotion":         {fen: "8/P6k/8/8/8/8/8/K7 w - - 0 1", moves: "1. a8=Q Kg7 2. Qb7+ *", path: "a7a8r h7g7"},
		"BlackToMove":              {fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1", moves: "1... Kf8 2. Rd8+ Ke7 *", path: "g8f8 d1d8", want: true},
		"BrokenPosition":           {fen: "not a position", moves: "1. e4 *"},
		"UnclosedComment":          {moves: "1. e4 {e5 2. Nf3 *", path: "e2e4"},
		"StrayClosingMarks":        {moves: "1. e4 ) } e5 *", path: "e2e4", want: true},
		"NullMoveEndsTheKnownLine": {moves: "1. e4 -- 2. d4 d5 *", path: "e2e4 d2d4"},
	} {
		t.Run(name, func(t *testing.T) {
			game := &lesson{fen: tc.fen, moves: tc.moves}
			if got := game.asks(turnAt(tc.path)); got != tc.want {
				t.Errorf("asks(%q) = %v, want %v", tc.path, got, tc.want)
			}
		})
	}
}

func TestAsksChecksTheMovesPlayed(t *testing.T) {
	game := &lesson{moves: "1. e4 e5 2. Nf3 *"}
	for move, want := range map[string]bool{
		"g1f3": true, "d2d4": true, "e1e2": true, "f1a6": true,
		// Blocked, empty, the opponent's, a capture of nothing and a promotion.
		"f1f3": false, "e4e5": false, "e2e3": false, "d7d5": false, "a2b3": false, "a2a3q": false,
		"e1g1": false, "d1d1": false, "g1e2": true,
	} {
		wrong := &database.LessonTurn{Path: "e2e4 e7e5", Wrong: []string{move}}
		if got := game.asks(wrong); got != want {
			t.Errorf("wrong move %s: got %v, want %v", move, got, want)
		}
		answer := &database.LessonTurn{Path: "e2e4 e7e5", Answer: &database.LessonAnswer{Move: move, Kind: "right"}}
		if got := game.asks(answer); got != want {
			t.Errorf("answer %s: got %v, want %v", move, got, want)
		}
	}
}

func courseOf(keyed bool, modules ...*database.CourseModule) *database.Course {
	return &database.Course{
		Type:        database.Study,
		Id:          "course",
		DefaultMode: "lesson",
		ItemsKeyed:  keyed,
		Chapters:    []*database.Chapter{nil, {Modules: append([]*database.CourseModule{nil}, modules...)}},
	}
}

func TestFindLesson(t *testing.T) {
	positional := courseOf(false,
		&database.CourseModule{Id: "m1", Pgns: []string{"1. a3 *", " \n", "1. b3 *"}},
		&database.CourseModule{Pgns: []string{"1. c3 *"}},
		&database.CourseModule{Id: "m1", Pgns: []string{"1. d3 *"}},
	)
	keyed := courseOf(true,
		&database.CourseModule{Id: "m1", Pgns: []string{
			"\uFEFF[Event \"A\"]\n[StudyKey \"m9/%22x%22\"]\n\n1. a3 *",
			"[StudyKey \"m9/%22x%22\"]\n\n1. b3 *",
			"[StudyKey \"k3x8p2q9aa\"] [StudyMode \"Lesson\"]\r\n\r\n1. c3 *",
		}},
		// The published FNV-1a hash of "a" is e40c292c.
		&database.CourseModule{Id: "m2", Pgns: []string{"a", "a"}},
	)
	modes := courseOf(true, &database.CourseModule{Id: "m1", Pgns: []string{
		"[StudyKey \"read\"]\n[StudyMode \"read\"]\n\n1. a3 *",
		"[StudyKey \"unknown\"]\n[StudyMode \"quiz\"]\n\n1. b3 *",
	}})
	noDefault := courseOf(true, modes.Chapters[1].Modules[1:]...)
	noDefault.DefaultMode = ""

	for name, tc := range map[string]struct {
		course *database.Course
		id     string
		moves  string
	}{
		"Position":                {positional, "m1/0", "1. a3 *"},
		"PositionSkipsBlankGames": {positional, "m1/1", "1. b3 *"},
		"ModuleWithoutId":         {positional, "c1-m2/0", "1. c3 *"},
		"RepeatedModuleId":        {positional, "m1/0~2", "1. d3 *"},
		"MissingPosition":         {positional, "m1/2", ""},
		"EscapedKey":              {keyed, `m9/"x"`, "1. a3 *"},
		"TagsOnOneLine":           {keyed, "k3x8p2q9aa", "1. c3 *"},
		"TextHash":                {keyed, "m2/xe40c292c", "a"},
		"RepeatedTextHash":        {keyed, "m2/xe40c292c~2", "a"},
		"PositionInAKeyedCourse":  {keyed, "m2/0", ""},
		"ReadChapter":             {modes, "read", ""},
		"UnknownModeInherits":     {modes, "unknown", "1. b3 *"},
		"NoMode":                  {noDefault, "unknown", ""},
		"EmptyCourse":             {&database.Course{DefaultMode: "lesson"}, "m1/0", ""},
	} {
		t.Run(name, func(t *testing.T) {
			game, ok := findLesson(tc.course, tc.id)
			if ok != (tc.moves != "") {
				t.Fatalf("found = %v, want %v", ok, tc.moves != "")
			}
			if ok && strings.TrimSpace(game.moves) != tc.moves {
				t.Errorf("moves = %q, want %q", game.moves, tc.moves)
			}
		})
	}
}
