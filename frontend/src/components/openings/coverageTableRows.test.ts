import { ignoredGapKey } from '@jackstenglein/chess-dojo-common/src/openings/database';
import { describe, expect, it } from 'vitest';
import { coverageEmptyMessage, listMutedCoverageRows } from './coverageTableRows';

const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

const explorerMoves = [
    { san: 'e5', white: 400, draws: 100, black: 400 },
    { san: 'c5', white: 200, draws: 50, black: 200 },
    { san: 'a6', white: 8, draws: 2, black: 5 },
    { san: 'h5', white: 2, draws: 0, black: 1 },
    { san: 'g5', white: 0, draws: 0, black: 0 },
];

const base = {
    fen,
    ply: 1,
    bookSans: ['e5'],
    explorerMoves,
    dismissedKeys: [] as string[],
    xPercent: 10,
    minGames: 20,
};

describe('listMutedCoverageRows', () => {
    it('puts moves below the cumulative % or min-games filters in belowThreshold', () => {
        const { belowThreshold, dismissed } = listMutedCoverageRows(base);
        expect(belowThreshold.map((r) => r.san)).toEqual(['a6', 'h5']);
        expect(dismissed).toEqual([]);
    });

    it('applies path reach to the cumulative %', () => {
        // c5 is ~33% locally; at 0.25 reach it is ~8% cumulative, below the 10% threshold.
        const { belowThreshold } = listMutedCoverageRows({ ...base, pathReach: 0.25 });
        expect(belowThreshold.map((r) => r.san)).toContain('c5');
    });

    it('keeps dismissed moves visible even when they are below the threshold', () => {
        const dismissedKeys = [ignoredGapKey(fen, 'a6'), ignoredGapKey(fen, 'c5')];
        const { belowThreshold, dismissed } = listMutedCoverageRows({ ...base, dismissedKeys });
        expect(dismissed.map((r) => r.san)).toEqual(['c5', 'a6']);
        expect(belowThreshold.map((r) => r.san)).toEqual(['h5']);
    });

    it('skips zero-game moves and marks book moves as covered', () => {
        const rows = listMutedCoverageRows({ ...base, bookSans: ['a6'] });
        expect(rows.belowThreshold.find((r) => r.san === 'g5')).toBeUndefined();
        expect(rows.belowThreshold.find((r) => r.san === 'a6')?.kind).toBe('covered');
    });

    it('returns nothing when the position has no games', () => {
        const rows = listMutedCoverageRows({ ...base, explorerMoves: [] });
        expect(rows).toEqual({ belowThreshold: [], dismissed: [] });
    });
});

describe('coverageEmptyMessage', () => {
    it('blames the explorer, not the position, when the scan failed', () => {
        expect(
            coverageEmptyMessage({ scanFailed: true, positionGames: undefined, xPercent: 5 }),
        ).toMatch(/Could not load Lichess data/);
    });

    it('says the position is outside the scan when it was never scanned', () => {
        expect(
            coverageEmptyMessage({ scanFailed: false, positionGames: undefined, xPercent: 5 }),
        ).toMatch(/not scanned.*under 5%/);
    });

    it('says there are no games when the explorer returned none', () => {
        expect(coverageEmptyMessage({ scanFailed: false, positionGames: 0, xPercent: 5 })).toMatch(
            /no games for this position/,
        );
    });

    it('keeps the plain message otherwise', () => {
        expect(coverageEmptyMessage({ scanFailed: false, positionGames: 500, xPercent: 5 })).toBe(
            'No qualifying opponent moves here.',
        );
    });
});
