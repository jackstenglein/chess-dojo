import { Chess } from '@jackstenglein/chess';
import { normalizeOpeningFen } from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';
import { describe, expect, it } from 'vitest';
import { findOpponentReplyToFen, isSameDrillBoardPosition } from './drillTransition';

describe('findOpponentReplyToFen', () => {
    it('finds the opponent reply that reaches the next card fen', () => {
        // After 1.e4, black plays e5 → next white-to-move card.
        const afterE4 = new Chess();
        afterE4.move('e4');
        const afterOur = afterE4.fen();

        const afterE5 = new Chess({ fen: afterOur });
        afterE5.move('e5');
        const nextFen = afterE5.fen();

        const reply = findOpponentReplyToFen(afterOur, nextFen);
        expect(reply?.san).toBe('e5');
        expect(reply?.from).toBe('e7');
        expect(reply?.to).toBe('e5');
    });

    it('returns null for an unrelated next fen', () => {
        const afterE4 = new Chess();
        afterE4.move('e4');
        // Sicilian start is not one reply from after e4… wait, c5 is a reply.
        // Use a fen that needs two moves (e.g. after 1.d4).
        const afterD4 = new Chess();
        afterD4.move('d4');
        const unrelated = normalizeOpeningFen(afterD4.fen());

        expect(findOpponentReplyToFen(afterE4.fen(), unrelated)).toBeNull();
    });

    it('returns null when next fen is the same position', () => {
        const afterE4 = new Chess();
        afterE4.move('e4');
        const fen = afterE4.fen();
        expect(findOpponentReplyToFen(fen, fen)).toBeNull();
    });
});

describe('isSameDrillBoardPosition', () => {
    it('is true when board already shows the next card (post-reply)', () => {
        const afterE4 = new Chess();
        afterE4.move('e4');
        const afterE5 = new Chess({ fen: afterE4.fen() });
        afterE5.move('e5');
        expect(isSameDrillBoardPosition(afterE5.fen(), afterE5.fen())).toBe(true);
    });

    it('is false for unrelated positions', () => {
        const start = new Chess().fen();
        const afterE4 = new Chess();
        afterE4.move('e4');
        expect(isSameDrillBoardPosition(start, afterE4.fen())).toBe(false);
    });
});
