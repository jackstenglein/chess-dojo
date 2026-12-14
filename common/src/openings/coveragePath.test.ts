import { describe, expect, it, vi } from 'vitest';
import {
    annotateOpponentNodesWithPathReach,
    cumulativeGapPercent,
    detectGapsAtPosition,
    explorerMoveShare,
    scanOpponentCoverageTree,
    type CoverageExplorerMove,
} from './coverage';
import { OpeningColor } from './database';
import { normalizeOpeningFen } from './pgnStats';

describe('path multiplication (cumulative coverage)', () => {
    it('multiplies pathReach by local share', () => {
        expect(cumulativeGapPercent(1, 50)).toBe(50);
        expect(cumulativeGapPercent(0.5, 50)).toBe(25);
        expect(cumulativeGapPercent(0.376, 63.3)).toBeCloseTo(23.8, 1);
        expect(cumulativeGapPercent(0, 80)).toBe(0);
    });

    it('reads explorer move share as a fraction of position games', () => {
        const moves: CoverageExplorerMove[] = [
            { san: 'e5', white: 40, black: 30, draws: 30 }, // 100
            { san: 'c5', white: 50, black: 30, draws: 20 }, // 100
        ];
        expect(explorerMoveShare(moves, 'e5', 200)).toBe(0.5);
        expect(explorerMoveShare(moves, 'c5', 200)).toBe(0.5);
        expect(explorerMoveShare(moves, 'd6', 200)).toBe(0);
    });

    it('1.e4 e5 2.Nf3: our moves = 100%, 1...e5 share multiplies into 2... gaps', () => {
        const pgn = '1. e4 e5 2. Nf3 *';
        const afterE4 = normalizeOpeningFen(
            'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
        );
        const afterNf3 = normalizeOpeningFen(
            'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 0 1',
        );

        // After 1.e4: e5 is 50% of games (book move we play).
        const e4Moves: CoverageExplorerMove[] = [
            { san: 'e5', white: 100, black: 50, draws: 50 }, // 200 of 400 = 50%
            { san: 'c5', white: 100, black: 50, draws: 50 }, // 200
        ];
        // After 2.Nf3: Nc6 50%, Nf6 50% locally.
        const nf3Moves: CoverageExplorerMove[] = [
            { san: 'Nc6', white: 100, black: 50, draws: 50 }, // 200 of 400 = 50%
            { san: 'Nf6', white: 100, black: 50, draws: 50 }, // 200
        ];

        const explorerByFen = new Map([
            [afterE4, e4Moves],
            [afterNf3, nf3Moves],
        ]);

        const nodes = annotateOpponentNodesWithPathReach({
            pgn,
            color: OpeningColor.white,
            maxPly: 10,
            explorerByFen,
        });

        const atE4 = nodes.find((n) => n.fen === afterE4);
        const atNf3 = nodes.find((n) => n.fen === afterNf3);
        expect(atE4?.pathReach).toBe(1); // only our e4 to get here
        expect(atNf3?.pathReach).toBeCloseTo(0.5, 5); // × e5's 50%

        const gaps = detectGapsAtPosition({
            fen: afterNf3,
            ply: 3,
            bookSans: [],
            explorerMoves: nf3Moves,
            positionGames: 400,
            pathReach: atNf3!.pathReach,
            xPercent: 5,
            minGames: 50,
        });

        // Local 50% × path 50% = 25% cumulative for both.
        expect(gaps).toHaveLength(2);
        for (const g of gaps) {
            expect(g.localPercent).toBe(50);
            expect(g.percent).toBeCloseTo(25, 5);
        }
    });

    it('drops deep lines below the cumulative X% threshold', () => {
        // pathReach 0.4 × local 10% = 4% < 5% threshold
        const gaps = detectGapsAtPosition({
            fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 0 1',
            ply: 3,
            bookSans: [],
            explorerMoves: [{ san: 'Nf6', white: 40, black: 30, draws: 30 }], // 100 of 1000
            positionGames: 1000,
            pathReach: 0.4,
            xPercent: 5,
            minGames: 50,
        });
        expect(gaps).toEqual([]);

        // Same local share with pathReach 1 still qualifies (10% ≥ 5%).
        const localOnly = detectGapsAtPosition({
            fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 0 1',
            ply: 3,
            bookSans: [],
            explorerMoves: [{ san: 'Nf6', white: 40, black: 30, draws: 30 }],
            positionGames: 1000,
            pathReach: 1,
            xPercent: 5,
            minGames: 50,
        });
        expect(localOnly.map((g) => g.san)).toEqual(['Nf6']);
        expect(localOnly[0].percent).toBe(10);
        expect(localOnly[0].localPercent).toBe(10);
    });
});

describe('scanOpponentCoverageTree', () => {
    it('skips explorer fetches when cumulative reach is already below xPercent', async () => {
        const afterE4 = normalizeOpeningFen(
            'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
        );
        const afterNf3 = normalizeOpeningFen(
            'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 0 1',
        );
        const fetchExplorerMoves = vi.fn(async (fen: string) => {
            if (fen === afterE4) {
                // Rare book move: 1% share → nextReach = 0.01 → below 5%
                return [
                    { san: 'e5', white: 1, black: 0, draws: 0 },
                    { san: 'c5', white: 99, black: 0, draws: 0 },
                ] satisfies CoverageExplorerMove[];
            }
            if (fen === afterNf3) {
                return [
                    { san: 'Nc6', white: 50, black: 0, draws: 0 },
                ] satisfies CoverageExplorerMove[];
            }
            return [];
        });

        const nodes = await scanOpponentCoverageTree({
            pgn: '1. e4 e5 2. Nf3 *',
            color: OpeningColor.white,
            fetchExplorerMoves,
            xPercent: 5,
            minGames: 1,
        });

        expect(nodes.map((n) => n.fen)).toEqual([afterE4]);
        expect(fetchExplorerMoves).toHaveBeenCalledTimes(1);
        expect(fetchExplorerMoves).toHaveBeenCalledWith(afterE4);
    });

    it('stops descending when position sample is below minGames', async () => {
        const afterE4 = normalizeOpeningFen(
            'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
        );
        const fetchExplorerMoves = vi.fn(async (fen: string) => {
            if (fen === afterE4) {
                return [{ san: 'e5', white: 10, black: 5, draws: 5 }] satisfies CoverageExplorerMove[];
            }
            return [{ san: 'Nc6', white: 100, black: 0, draws: 0 }];
        });

        const nodes = await scanOpponentCoverageTree({
            pgn: '1. e4 e5 2. Nf3 *',
            color: OpeningColor.white,
            fetchExplorerMoves,
            xPercent: 5,
            minGames: 50,
        });

        expect(nodes).toHaveLength(1);
        expect(nodes[0].fen).toBe(afterE4);
        expect(nodes[0].positionGames).toBe(20);
        expect(fetchExplorerMoves).toHaveBeenCalledTimes(1);
    });
});
