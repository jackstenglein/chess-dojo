package main

import (
	"cmp"
	"regexp"
	"strings"

	"github.com/corentings/chess"
)

const startFen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"

// sanMove captures the piece, origin file and rank, destination, promotion and castling.
var (
	sanMove    = regexp.MustCompile(`^(?:([PNBRQK]?)([a-h]?)([1-8]?)[x-]?([a-h][1-8])(?:=?([NBRQ]))?|([O0]-[O0](?:-[O0])?))[+#!?]*$`)
	moveNumber = regexp.MustCompile(`^\d*\.+`)
)

// Each node links a PGN move to its main continuation and variations.
type node struct {
	san  []string
	next []*node
}

// parseMoves builds a variation tree from the SAN moves in a PGN.
func parseMoves(text string) *node {
	type line struct {
		// The position before the last move. A variation starts there.
		before *node
		last   *node
	}
	root := &node{}
	at := line{root, root}
	var outer []line
	for i := 0; i < len(text); {
		end := i + 1
		switch text[i] {
		case ' ', '\t', '\r', '\n', '}':
		case '{':
			end = after(text, i, "}")
		case ';':
			end = after(text, i, "\n")
		case '(':
			outer = append(outer, at)
			at.last = at.before
		case ')':
			if len(outer) > 0 {
				at = outer[len(outer)-1]
				outer = outer[:len(outer)-1]
			}
		default:
			if length := strings.IndexAny(text[end:], " \t\r\n{}();$"); length >= 0 {
				end += length
			} else {
				end = len(text)
			}
			token := moveNumber.ReplaceAllString(text[i:end], "")
			if san := sanMove.FindStringSubmatch(token); san != nil {
				move := &node{san: san}
				at.last.next = append(at.last.next, move)
				at = line{at.last, move}
			}
		}
		i = end
	}
	return root
}

// after returns the index after the next stop, or the end of the text.
func after(text string, from int, stop string) int {
	if length := strings.Index(text[from:], stop); length >= 0 {
		return from + length + len(stop)
	}
	return len(text)
}

type board struct {
	position *chess.Position
}

// newBoard reads a FEN. Fields after the pieces can be missing. It ignores the
// move counters because they don't change which moves are legal.
func newBoard(fen string) (*board, bool) {
	fields := strings.Fields(fen)
	if given := len(fields); given < 4 {
		fields = append(fields, []string{"", "w", "-", "-"}[given:]...)
	}
	fields = append(fields[:4], "0", "1")
	position := &chess.Position{}
	if err := position.UnmarshalText([]byte(strings.Join(fields, " "))); err != nil {
		return nil, false
	}
	return &board{position}, true
}

// matches checks whether the SAN and UCI strings describe the same legal move.
func (b *board) matches(san []string, uci string) bool {
	move := b.legal(uci)
	if move == nil {
		return false
	}
	if castling := san[6]; castling != "" {
		if len(castling) == len("O-O") {
			return move.HasTag(chess.KingSideCastle)
		}
		return move.HasTag(chess.QueenSideCastle)
	}
	from, to := uci[:2], uci[2:4]
	kind := b.position.Board().Piece(move.S1()).Type()
	return !move.HasTag(chess.KingSideCastle|chess.QueenSideCastle) &&
		strings.ToLower(cmp.Or(san[1], "P")) == kind.String() &&
		(san[2] == "" || san[2] == from[:1]) &&
		(san[3] == "" || san[3] == from[1:]) &&
		san[4] == to &&
		strings.ToLower(san[5]) == uci[4:]
}

func (b *board) canPlay(uci string) bool {
	return b.legal(uci) != nil
}

func (b *board) play(uci string) {
	// Update treats nil as a null move.
	if move := b.legal(uci); move != nil {
		b.position = b.position.Update(move)
	}
}

// legal returns the legal move with this UCI notation, or nil.
func (b *board) legal(uci string) *chess.Move {
	for _, move := range b.position.ValidMoves() {
		if (chess.UCINotation{}).Encode(b.position, move) == uci && b.hasPieces(move) {
			return move
		}
	}
	return nil
}

// hasPieces reports whether the other pieces in a castling or en passant move
// are there. The library takes both from the FEN without checking the squares.
func (b *board) hasPieces(move *chess.Move) bool {
	from, to, turn := move.S1(), move.S2(), b.position.Turn()
	has := func(square chess.Square, kind chess.PieceType, color chess.Color) bool {
		return b.position.Board().Piece(square) == chess.NewPiece(kind, color)
	}
	switch {
	case move.HasTag(chess.KingSideCastle):
		return has(from, chess.King, turn) && has(from+3, chess.Rook, turn)
	case move.HasTag(chess.QueenSideCastle):
		return has(from, chess.King, turn) && has(from-4, chess.Rook, turn)
	case move.HasTag(chess.EnPassant) && from.File() != to.File():
		return has(chess.NewSquare(to.File(), from.Rank()), chess.Pawn, turn.Other())
	}
	return true
}
