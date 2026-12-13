import { describe, expect, it } from 'vitest';
import {
    detectGapsAtPosition,
} from '@jackstenglein/chess-dojo-common/src/openings/coverage';
import { bookSansAtFen } from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';

describe('coverage at 2.Nf3 position', () => {
    it('flags Nc6, d6, Nf6 when book has no black replies', () => {
        const pgn = '1. e4 e5 2. Nf3 *';
        const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 0 1';
        const bookSans = bookSansAtFen(pgn, fen);
        expect(bookSans).toEqual([]);

        // Live Lichess @1600 proportions (scaled to keep min-games checks).
        const explorerMoves = [
            { san: 'Nc6', white: 90, black: 40, draws: 20 }, // 150 → 63%
            { san: 'd6', white: 25, black: 10, draws: 5 }, // 40 → need bump for min 50
            { san: 'Nf6', white: 18, black: 8, draws: 4 }, // 30 → bump
            { san: 'Bc5', white: 3, black: 1, draws: 1 },
        ];
        // Use absolute live-scale counts so minGames=50 is satisfied.
        const live = [
            { san: 'Nc6', white: 90_000_000, black: 30_000_000, draws: 26_000_000 },
            { san: 'd6', white: 20_000_000, black: 10_000_000, draws: 8_000_000 },
            { san: 'Nf6', white: 14_000_000, black: 6_000_000, draws: 5_000_000 },
            { san: 'Bc5', white: 3_000_000, black: 2_000_000, draws: 1_000_000 },
        ];
        void explorerMoves;
        const total = live.reduce((s, m) => s + m.white + m.black + m.draws, 0);
        const gaps = detectGapsAtPosition({
            fen,
            ply: 3,
            bookSans,
            explorerMoves: live,
            positionGames: total,
            xPercent: 5,
            minGames: 50,
        });
        const sans = gaps.map((g) => g.san);
        expect(sans).toEqual(expect.arrayContaining(['Nc6', 'd6', 'Nf6']));
        expect(sans).not.toContain('Bc5');
        const nc6 = gaps.find((g) => g.san === 'Nc6');
        expect(nc6?.white).toBe(90_000_000);
        expect(nc6?.draws).toBe(26_000_000);
        expect(nc6?.black).toBe(30_000_000);
        // pathReach defaults to 1 → cumulative equals local
        expect(nc6?.localPercent).toBeCloseTo(nc6!.percent, 5);
    });
});
