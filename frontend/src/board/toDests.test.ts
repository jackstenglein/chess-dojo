import { Chess, Move, SQUARES } from '@jackstenglein/chess';
import { describe, expect, it } from 'vitest';
import { toDests } from './Board';

/** The square-by-square way toDests used to work, kept to check the new one against. */
function toDestsBySquare(chess: Chess) {
    const disableNullMoves = chess.disableNullMoves || Boolean(chess.currentMove()?.isNullMove);
    const dests = new Map<string, string[]>();
    SQUARES.forEach((s) => {
        const moves = chess.moves({ square: s, disableNullMoves });
        dests.set(
            s,
            (moves || []).map((m) => (m as Move).to),
        );
    });
    return dests;
}

function sorted(dests: Map<string, string[]>) {
    return [...dests.entries()].map(([k, v]) => [k, [...v].sort()]).sort();
}

const fens = [
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    // Castling both ways
    'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1',
    // En passant
    'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3',
    // Promotion, with captures
    'r1b1k3/1P6/8/8/8/8/8/4K3 w - - 0 1',
    // In check
    'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3',
    // Pinned pieces
    '4k3/4r3/8/8/8/8/4B3/4K3 w - - 0 1',
    // Stalemate
    '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1',
    // Checkmate
    'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3',
];

describe('toDests', () => {
    for (const disableNullMoves of [false, true]) {
        describe(`with null moves ${disableNullMoves ? 'off' : 'on'}`, () => {
            it.each(fens)('matches the square-by-square moves for %s', (fen) => {
                const chess = new Chess({ fen, disableNullMoves });
                const dests = toDests(chess);
                expect(dests.size).toBe(64);
                expect(sorted(dests)).toEqual(sorted(toDestsBySquare(chess)));
            });

            it('matches through a whole game', () => {
                const chess = new Chess({ disableNullMoves });
                const moves =
                    'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4 Qc7 Nbd2 cxd4 cxd4 Nc6 Nb3 a5 Be3 a4 Nbd2 Bd7 Rc1 Qb7'.split(
                        ' ',
                    );
                for (const m of moves) {
                    expect(sorted(toDests(chess))).toEqual(sorted(toDestsBySquare(chess)));
                    chess.move(m);
                }
                expect(sorted(toDests(chess))).toEqual(sorted(toDestsBySquare(chess)));
            });
        });
    }

    it('matches after a null move', () => {
        const chess = new Chess({ disableNullMoves: false });
        chess.move('e4');
        chess.move('Z0');
        expect(chess.currentMove()?.isNullMove).toBe(true);
        expect(sorted(toDests(chess))).toEqual(sorted(toDestsBySquare(chess)));
    });
});
