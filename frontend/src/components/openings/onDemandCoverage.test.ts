import { normalizeOpeningFen } from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';
import { describe, expect, it, vi } from 'vitest';
import { loadOnDemandPosition, type PositionExplorerData } from './onDemandCoverage';

const move = (san: string, games: number) => ({ san, white: games, black: 0, draws: 0 });

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4_C6 = 'rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
const AFTER_D4_D5 = 'rnbqkbnr/pp2pppp/2p5/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3';

describe('loadOnDemandPosition', () => {
    const line = [
        { fenBefore: START, san: 'e4' },
        { fenBefore: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', san: 'c6' },
        { fenBefore: AFTER_E4_C6, san: 'd4' },
        { fenBefore: 'rnbqkbnr/pp1ppppp/2p5/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 2', san: 'd5' },
    ];

    it('multiplies the opponent shares along the line and fetches what the scan lacks', async () => {
        const scanned = new Map<string, PositionExplorerData>([
            [
                normalizeOpeningFen(START),
                { explorerMoves: [move('e4', 50), move('d4', 50)], positionGames: 100 },
            ],
        ]);
        const fetchExplorerMoves = vi.fn((fen: string) =>
            Promise.resolve(
                fen === AFTER_E4_C6
                    ? [move('d4', 20), move('Nf3', 80)]
                    : [move('Nc3', 10), move('exd5', 10)],
            ),
        );

        const result = await loadOnDemandPosition({
            fen: AFTER_D4_D5,
            line,
            ourSide: 'b',
            scanned,
            fetchExplorerMoves,
        });

        expect(result?.pathReach).toBeCloseTo(0.5 * 0.2);
        expect(result?.positionGames).toBe(20);
        expect(result?.explorerMoves.map((m) => m.san)).toEqual(['Nc3', 'exd5']);
        expect(fetchExplorerMoves.mock.calls.map(([fen]) => fen)).toEqual([
            AFTER_E4_C6,
            AFTER_D4_D5,
        ]);
    });

    it('gives a reach of 0 when the opponent move was never played in the explorer', async () => {
        const result = await loadOnDemandPosition({
            fen: AFTER_E4_C6,
            line: line.slice(0, 2),
            ourSide: 'b',
            scanned: new Map(),
            fetchExplorerMoves: () => Promise.resolve([move('d4', 10)]),
        });
        expect(result?.pathReach).toBe(0);
    });

    it('stops when cancelled', async () => {
        const result = await loadOnDemandPosition({
            fen: AFTER_D4_D5,
            line,
            ourSide: 'b',
            scanned: new Map(),
            fetchExplorerMoves: () => Promise.resolve([move('e4', 1)]),
            shouldCancel: () => true,
        });
        expect(result).toBeNull();
    });

    it('propagates fetch failures', async () => {
        await expect(
            loadOnDemandPosition({
                fen: AFTER_D4_D5,
                line,
                ourSide: 'b',
                scanned: new Map(),
                fetchExplorerMoves: () => Promise.reject(new Error('unavailable')),
            }),
        ).rejects.toThrow('unavailable');
    });
});
