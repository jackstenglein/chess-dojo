import { calculateTimeRating } from '@jackstenglein/chess-dojo-common/src/ratings/clockRating';
import { describe, expect, it } from 'vitest';
import { buildClockGraph, getTimeControls } from './clockGraphData';
import { LiveMove, START_CLOCK_SECONDS } from './lichessFeed';

/** Moves where each player spends the given seconds on every move. */
function movesSpending(plies: number, spent: number, start = START_CLOCK_SECONDS): LiveMove[] {
    return Array.from({ length: plies }, (_, i) => ({
        ply: i + 1,
        san: 'x',
        uci: 'x',
        from: 'a1',
        to: 'a2',
        fen: '',
        clock: start - spent * Math.ceil((i + 1) / 2),
    }));
}

describe('getTimeControls', () => {
    it('has the match clock: 40 moves in two hours, then 30 minutes with 30 seconds a move', () => {
        expect(getTimeControls(START_CLOCK_SECONDS)).toEqual([
            { moves: 40, seconds: 7200 },
            { seconds: 1800, increment: 30 },
        ]);
    });

    it("has an added game's own clock", () => {
        expect(getTimeControls(180, 2)).toEqual([{ seconds: 180, increment: 2 }]);
    });
});

describe('buildClockGraph', () => {
    it("puts each player's clock after their move on their own line", () => {
        const graph = buildClockGraph(movesSpending(4, 60));
        expect(graph.white).toEqual([
            { moveNumber: 0, seconds: 7200, ply: 0 },
            { moveNumber: 1, seconds: 7140, ply: 1 },
            { moveNumber: 2, seconds: 7080, ply: 3 },
        ]);
        expect(graph.black.map((p) => p.ply)).toEqual([0, 2, 4]);
    });

    it('rates both players the way the game editor does', () => {
        const moves = movesSpending(60, 100);
        const graph = buildClockGraph(moves);
        const controls = getTimeControls(START_CLOCK_SECONDS);
        expect(graph.whiteRating).toEqual(calculateTimeRating(controls, graph.white));
        expect(graph.blackRating).toEqual(calculateTimeRating(controls, graph.black));
        expect(graph.whiteRating?.rating).toBeGreaterThan(0);
        // The ideal clock starts at move 5 and runs as far as the game has gone.
        expect(graph.ideal[0].moveNumber).toBe(5);
        expect(graph.ideal.at(-1)?.moveNumber).toBe(30);
    });

    it('keeps the last clock for a move Lichess sent none for', () => {
        const moves = movesSpending(4, 60);
        moves[2] = { ...moves[2], clock: undefined };
        expect(buildClockGraph(moves).white[2].seconds).toBe(7140);
    });

    it('has nothing to show without clocks', () => {
        const moves = movesSpending(4, 60).map((m) => ({ ...m, clock: undefined }));
        expect(buildClockGraph(moves).hasClocks).toBe(false);
    });

    it('has no rating for a game under 30 minutes, as in the game editor', () => {
        const graph = buildClockGraph(movesSpending(40, 2, 180), 180, 2);
        expect(graph.hasClocks).toBe(true);
        expect(graph.whiteRating).toBeUndefined();
        expect(graph.ideal).toEqual([]);
    });
});
