import { Chess, toDests } from '@/board/Board';
import { describe, expect, it } from 'vitest';
import { legalChess } from './MixBoard';

const FEN = 'r4r2/ppp5/4q1p1/4pk2/5p1Q/5R1P/PPP5/5R1K w - - 0 31';

/** Every move the board lets the player make, e.g. "h1g1". */
const movesOf = (chess: Chess) =>
    [...toDests(chess)].flatMap(([from, tos]) => tos.map((to) => `${from}${to}`));

describe('legalChess', () => {
    it('does not let a king take the other king', () => {
        // The board loads each puzzle into the same game.
        const chess = legalChess();
        chess.load(FEN);
        const moves = movesOf(chess);
        expect(moves).toContain('h1g1');
        expect(moves).not.toContain('h1f5');
        expect(chess.move({ from: 'h1', to: 'f5' })).toBeNull();
        expect(chess.fen()).toBe(FEN);
    });

    it('does not let it after a move either', () => {
        const chess = legalChess(FEN);
        chess.move('h1g1');
        expect(movesOf(chess)).not.toContain('f5g1');
        expect(chess.move({ from: 'f5', to: 'g1' })).toBeNull();
    });
});
