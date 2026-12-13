import { describe, expect, it } from 'vitest';
import {
    collectOpponentNodes,
    detectGapsAtPosition,
    explorerMoveGames,
} from './coverage';
import { ignoredGapKey } from './database';
import { normalizeOpeningFen } from './pgnStats';

describe('detectGapsAtPosition', () => {
    const startFen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

    it('flags popular missing moves and skips book / low-sample / ignored', () => {
        const fen = normalizeOpeningFen(startFen);
        const explorerMoves = [
            { san: 'c5', white: 40, black: 30, draws: 30 }, // 100 games, 50% of 200
            { san: 'e5', white: 30, black: 20, draws: 20 }, // 70 games, in book
            { san: 'e6', white: 10, black: 5, draws: 5 }, // 20 games < 50
            { san: 'c6', white: 5, black: 3, draws: 2 }, // 10 games, low %
        ];
        const positionGames = 200;
        const ignored = [ignoredGapKey(fen, 'c5')];

        // Without ignore: c5 is a gap
        expect(
            detectGapsAtPosition({
                fen,
                ply: 1,
                bookSans: ['e5'],
                explorerMoves,
                positionGames,
                xPercent: 5,
                minGames: 50,
            }).map((g) => g.san),
        ).toEqual(['c5']);

        // With ignore: no gaps
        expect(
            detectGapsAtPosition({
                fen,
                ply: 1,
                bookSans: ['e5'],
                explorerMoves,
                ignoredGaps: ignored,
                positionGames,
                xPercent: 5,
                minGames: 50,
            }),
        ).toEqual([]);
    });

    it('computes game counts from WDL fields', () => {
        expect(explorerMoveGames({ san: 'e5', white: 1, black: 2, draws: 3 })).toBe(6);
    });
});

describe('collectOpponentNodes', () => {
    it('collects black-to-move nodes for a white repertoire, merging siblings', () => {
        const nodes = collectOpponentNodes({
            pgn: '1. e4 e5 (1... c5) 2. Nf3 *',
            color: 'white',
            maxPly: 10,
        });

        // After 1.e4, black to move with book sans e5 and c5
        const afterE4 = nodes.find((n) => n.bookSans.includes('e5') && n.bookSans.includes('c5'));
        expect(afterE4).toBeDefined();
        expect(afterE4?.ply).toBe(1);
        expect(afterE4?.fen).toContain(' b ');

        // Starting position is white to move — not an opponent node
        expect(nodes.every((n) => n.fen.split(' ')[1] === 'b')).toBe(true);
    });

    it('respects maxPly', () => {
        const shallow = collectOpponentNodes({
            pgn: '1. e4 e5 2. Nf3 Nc6 3. Bb5 *',
            color: 'white',
            maxPly: 1,
        });
        expect(shallow.every((n) => n.ply < 1)).toBe(true);
        // ply 0 is start (white) — skipped; no opponent node reached within maxPly 1
        // After e4 ply becomes 1, which is not < maxPly for further walk, but the node at ply 1
        // is collected when ply (0) < maxPly before walking into e4... Actually:
        // walk(null, 0): ply 0 < 1, siblings=[e4], side=w not opponent, walk(e4, 1):
        // walk(e4, 1): ply 1 >= 1, return. So no opponent nodes.
        expect(shallow).toEqual([]);
    });
});
