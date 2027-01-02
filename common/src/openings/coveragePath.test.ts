import { Chess } from '@jackstenglein/chess';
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
        if (!atNf3) {
            return;
        }

        const gaps = detectGapsAtPosition({
            fen: afterNf3,
            ply: 3,
            bookSans: [],
            explorerMoves: nf3Moves,
            positionGames: 400,
            pathReach: atNf3.pathReach,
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
        const fetchExplorerMoves = vi.fn((fen: string) => {
            if (fen === afterE4) {
                // Rare book move: 1% share → nextReach = 0.01 → below 5%
                return Promise.resolve([
                    { san: 'e5', white: 1, black: 0, draws: 0 },
                    { san: 'c5', white: 99, black: 0, draws: 0 },
                ] satisfies CoverageExplorerMove[]);
            }
            if (fen === afterNf3) {
                return Promise.resolve([
                    { san: 'Nc6', white: 50, black: 0, draws: 0 },
                ] satisfies CoverageExplorerMove[]);
            }
            return Promise.resolve([]);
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
        const fetchExplorerMoves = vi.fn((fen: string) => {
            if (fen === afterE4) {
                return Promise.resolve([
                    { san: 'e5', white: 10, black: 5, draws: 5 },
                ] satisfies CoverageExplorerMove[]);
            }
            return Promise.resolve([{ san: 'Nc6', white: 100, black: 0, draws: 0 }]);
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

    it('fetches independent opponent branches concurrently', async () => {
        let inFlight = 0;
        let maxInFlight = 0;
        const fetchExplorerMoves = vi.fn(async () => {
            inFlight += 1;
            maxInFlight = Math.max(maxInFlight, inFlight);
            await new Promise((resolve) => setTimeout(resolve, 20));
            inFlight -= 1;
            return [
                { san: 'e5', white: 50, black: 0, draws: 0 },
                { san: 'd5', white: 50, black: 0, draws: 0 },
            ] satisfies CoverageExplorerMove[];
        });

        await scanOpponentCoverageTree({
            pgn: '1. e4 (1. d4 d5) e5 *',
            color: OpeningColor.white,
            fetchExplorerMoves,
            xPercent: 1,
            minGames: 1,
        });

        expect(fetchExplorerMoves.mock.calls.length).toBeGreaterThanOrEqual(2);
        expect(maxInFlight).toBeGreaterThan(1);
    });
});

describe('Caro-Kann line ending in 4...Nf6 (Black repertoire)', () => {
    const pgn = '1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Nf6 *';
    const caroKann: Record<string, CoverageExplorerMove[]> = {};
    const position = (moves: [string, number][]): CoverageExplorerMove[] =>
        moves.map(([san, games]) => ({
            san,
            white: games / 2,
            black: games / 4,
            draws: games / 4,
        }));

    // Fixture shares are rough Lichess numbers; only the order of magnitude matters here.
    const history = new Chess({ pgn }).history();
    const fens = [
        normalizeOpeningFen(new Chess().fen()),
        ...[1, 3, 5, 7].map((i) => normalizeOpeningFen(history[i].fen)),
    ];
    caroKann[fens[0]] = position([
        ['e4', 5300],
        ['d4', 3000],
        ['Nf3', 800],
        ['c4', 600],
    ]);
    caroKann[fens[1]] = position([
        ['d4', 5500],
        ['Nf3', 1500],
        ['Nc3', 1000],
        ['c4', 800],
    ]);
    caroKann[fens[2]] = position([
        ['Nc3', 4500],
        ['e5', 3000],
        ['exd5', 2000],
        ['f3', 500],
    ]);
    caroKann[fens[3]] = position([
        ['Nxe4', 9500],
        ['Qe2', 100],
    ]);
    caroKann[fens[4]] = position([
        ['Nxf6+', 7000],
        ['Ng3', 1500],
        ['Bd3', 800],
        ['Nxg5', 100],
    ]);

    it('scans the position after 4...Nf6 and lists 5.Nxf6+ as a gap', async () => {
        const nodes = await scanOpponentCoverageTree({
            pgn,
            color: OpeningColor.black,
            fetchExplorerMoves: (fen) => Promise.resolve(caroKann[normalizeOpeningFen(fen)] ?? []),
            xPercent: 5,
            minGames: 50,
        });

        const last = nodes.find((n) => n.fen === fens[4]);
        expect(last).toBeDefined();
        expect(last?.pathReach).toBeGreaterThan(0.1);
        expect(last?.explorerMoves.map((m) => m.san)).toContain('Nxf6+');
    });

    it('has no rows at 4...Nf6 only when the explorer returned no moves for it', async () => {
        const nodes = await scanOpponentCoverageTree({
            pgn,
            color: OpeningColor.black,
            fetchExplorerMoves: (fen) =>
                Promise.resolve(
                    normalizeOpeningFen(fen) === fens[4]
                        ? []
                        : (caroKann[normalizeOpeningFen(fen)] ?? []),
                ),
            xPercent: 5,
            minGames: 50,
        });

        const last = nodes.find((n) => n.fen === fens[4]);
        expect(last?.positionGames).toBe(0);
    });
});
