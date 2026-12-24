package main

import (
	"strings"
	"testing"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

// legalBoard plays space-separated UCI moves from a FEN.
func legalBoard(t *testing.T, fen, path string) *board {
	t.Helper()
	b, ok := newBoard(fen)
	if !ok {
		t.Fatalf("newBoard(%q) rejected the FEN", fen)
	}
	for _, move := range strings.Fields(path) {
		if !b.canPlay(move) {
			t.Fatalf("canPlay(%q) = false on the path %q", move, path)
		}
		b.play(move)
	}
	return b
}

func TestLegalMoves(t *testing.T) {
	const (
		pinned    = "k3r3/8/8/8/8/8/4N3/1N2K3 w - - 0 1"
		castling  = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1"
		enPassant = "4k3/8/8/8/4p3/8/3P4/4K3 w - - 0 1"
		promotion = "8/P7/8/8/8/8/8/k1K5 w - - 0 1"
	)
	tests := []struct {
		name string
		fen  string
		path string
		move string
		want bool
	}{
		{"pinned knight", pinned, "", "e2c3", false},
		{"free knight", pinned, "", "b1c3", true},
		{"ignores check", "k3r3/8/8/8/8/8/8/4K2N w - - 0 1", "", "h1g3", false},
		{"leaves check", "k3r3/8/8/8/8/8/8/4K2N w - - 0 1", "", "e1d1", true},
		{"wrong side", startFen, "", "e7e5", false},

		{"castles kingside", castling, "", "e1g1", true},
		{"castles queenside", castling, "", "e1c1", true},
		{"castles through the new rook", castling, "e1g1", "e8g8", false},
		{"castles away from the new rook", castling, "e1g1", "e8c8", true},
		{"castles after the king moved", castling, "e1e2 e8e7 e2e1 e7e8", "e1g1", false},
		{"castles without the right", "4k3/8/8/8/8/8/8/4K2R w - - 0 1", "", "e1g1", false},
		{"castles out of check", "4k3/8/8/8/8/4r3/8/4K2R w K - 0 1", "", "e1g1", false},
		{"castles through check", "4k3/8/8/8/8/5r2/8/4K2R w K - 0 1", "", "e1g1", false},
		{"castles without the king", "4k3/8/8/8/8/8/4K3/7R w K - 0 1", "", "e1g1", false},
		{"castles without the rook", "4k3/8/8/8/8/8/8/4K3 w KQ - 0 1", "", "e1c1", false},

		{"en passant", enPassant, "d2d4", "e4d3", true},
		{"en passant takes the pawn", enPassant, "d2d4 e4d3", "d4d5", false},
		{"en passant too late", enPassant, "d2d4 e8e7 e1e2 e7e8 e2e1", "e4d3", false},
		{"en passant from the FEN", "8/8/8/K2pP3/8/8/8/7k w - d6 0 1", "", "e5d6", true},
		{"en passant exposes the king", "8/8/8/K2pP2r/8/8/8/7k w - d6 0 1", "", "e5d6", false},
		{"en passant without the pawn", "8/8/8/K3P3/8/8/8/7k w - d6 0 1", "", "e5d6", false},

		{"promotes", promotion, "", "a7a8n", true},
		{"promotes to nothing", promotion, "", "a7a8", false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := legalBoard(t, tt.fen, tt.path).canPlay(tt.move); got != tt.want {
				t.Errorf("canPlay(%q) = %t, want %t", tt.move, got, tt.want)
			}
		})
	}
}

func TestLegalSan(t *testing.T) {
	const (
		pinned    = "k3r3/8/8/8/8/8/4N3/1N2K3 w - - 0 1"
		knights   = "4k3/8/8/8/8/8/4N3/1N2K3 w - - 0 1"
		castling  = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1"
		promotion = "8/P7/8/8/8/8/8/k1K5 w - - 0 1"
	)
	tests := []struct {
		fen  string
		san  string
		uci  string
		want bool
	}{
		{pinned, "Nc3", "b1c3", true},
		{pinned, "Nc3", "e2c3", false},
		{knights, "Nbc3", "b1c3", true},
		{knights, "Nbc3", "e2c3", false},
		{knights, "N2c3", "e2c3", true},
		{castling, "O-O", "e1g1", true},
		{castling, "O-O", "e1c1", false},
		{castling, "0-0-0", "e1c1", true},
		{castling, "Kg1", "e1g1", false},
		{castling, "Rxa8+", "a1a8", true},
		{promotion, "a8=Q+", "a7a8q", true},
		{promotion, "a8=N", "a7a8q", false},
	}
	for _, tt := range tests {
		t.Run(tt.san+" "+tt.uci, func(t *testing.T) {
			san := sanMove.FindStringSubmatch(tt.san)
			if san == nil {
				t.Fatalf("sanMove doesn't match %q", tt.san)
			}
			if got := legalBoard(t, tt.fen, "").matches(san, tt.uci); got != tt.want {
				t.Errorf("matches(%q, %q) = %t, want %t", tt.san, tt.uci, got, tt.want)
			}
		})
	}
}

func TestLegalFen(t *testing.T) {
	tests := []struct {
		name string
		fen  string
		want bool
	}{
		{"start", startFen, true},
		{"pieces only", "4k3/8/8/8/8/8/4P3/4K3", true},
		{"bad counters", "4k3/8/8/8/8/8/4P3/4K3 w - - 0 0", true},
		{"blank", " ", false},
		{"not a FEN", "not a fen", false},
		{"seven ranks", "4k3/8/8/8/8/8/4K3 w - - 0 1", false},
		{"long rank", "4k3/9/8/8/8/8/8/4K3 w - - 0 1", false},
		{"short rank", "4k3/7/8/8/8/8/8/4K3 w - - 0 1", false},
		{"unknown piece", "4k3/8/8/8/8/8/4X3/4K3 w - - 0 1", false},
		{"unknown side", "4k3/8/8/8/8/8/8/4K3 x - - 0 1", false},
		{"unknown right", "4k3/8/8/8/8/8/8/4K3 w X - 0 1", false},
		{"unknown en passant square", "4k3/8/8/8/8/8/8/4K3 w - z9 0 1", false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			b, ok := newBoard(tt.fen)
			if ok != tt.want || (b != nil) != tt.want {
				t.Errorf("newBoard(%q) = %v, %t, want %t", tt.fen, b, ok, tt.want)
			}
		})
	}
}

func TestLegalWrongMoves(t *testing.T) {
	game := &lesson{fen: "k3r3/8/8/8/8/8/4N3/1N2K3 w - - 0 1", moves: "1. Nbc3 *"}
	if !game.asks(&database.LessonTurn{Wrong: []string{"b1a3"}}) {
		t.Error("asks rejected a legal wrong move")
	}
	if game.asks(&database.LessonTurn{Wrong: []string{"e2c3"}}) {
		t.Error("asks accepted a pinned knight's move")
	}
}
