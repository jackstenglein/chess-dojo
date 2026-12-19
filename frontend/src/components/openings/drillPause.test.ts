import { describe, expect, it } from 'vitest';
import {
    migrateDrillPauseMode,
    repertoireCommentsForMove,
    shouldPauseAfterSolve,
} from './drillPause';

describe('migrateDrillPauseMode', () => {
    it('maps legacy booleans', () => {
        expect(migrateDrillPauseMode(true)).toBe('always');
        expect(migrateDrillPauseMode(false)).toBe('never');
        expect(migrateDrillPauseMode('true')).toBe('always');
        expect(migrateDrillPauseMode('false')).toBe('never');
    });

    it('keeps valid modes and defaults unknown', () => {
        expect(migrateDrillPauseMode('always')).toBe('always');
        expect(migrateDrillPauseMode('never')).toBe('never');
        expect(migrateDrillPauseMode('ifComments')).toBe('ifComments');
        expect(migrateDrillPauseMode('nope')).toBe('always');
        expect(migrateDrillPauseMode(undefined)).toBe('always');
    });
});

describe('shouldPauseAfterSolve', () => {
    it('respects always / never / ifComments', () => {
        expect(shouldPauseAfterSolve('always', false)).toBe(true);
        expect(shouldPauseAfterSolve('never', true)).toBe(false);
        expect(shouldPauseAfterSolve('ifComments', true)).toBe(true);
        expect(shouldPauseAfterSolve('ifComments', false)).toBe(false);
    });
});

describe('repertoireCommentsForMove', () => {
    const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

    it('returns commentAfter on the solved move', () => {
        const pgn = '1. e4 { Develop the center } e5 *';
        const text = repertoireCommentsForMove(pgn, startFen, 'e4');
        expect(text).toContain('Develop the center');
    });

    it('returns null when the move has no text comments', () => {
        const pgn = '1. e4 e5 *';
        expect(repertoireCommentsForMove(pgn, startFen, 'e4')).toBeNull();
    });
});
