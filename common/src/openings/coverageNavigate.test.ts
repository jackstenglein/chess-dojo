import { describe, expect, it } from 'vitest';
import type { CoverageGap } from './coverage';
import {
    pickBiggestGapPosition,
    pickFirstGapPosition,
    pickNextGapInLine,
    type CoveragePosition,
} from './coverageNavigate';

function gap(san: string, percent: number): CoverageGap {
    return {
        fen: 'f',
        san,
        percent,
        localPercent: percent,
        games: 100,
        ply: 1,
        key: `f|${san}`,
        white: 50,
        black: 40,
        draws: 10,
    };
}

function pos(
    fen: string,
    ply: number,
    order: number,
    gaps: CoverageGap[],
): CoveragePosition {
    return { fen, ply, order, gaps };
}

describe('coverage navigation picks', () => {
    const a = pos('A', 1, 0, [gap('e5', 40)]);
    const b = pos('B', 3, 1, [gap('Nc6', 63), gap('Nf6', 11)]);
    const c = pos('C', 3, 2, [gap('c5', 50)]);
    const d = pos('D', 5, 3, []);

    it('picks biggest by max gap percent, then ply, then order', () => {
        expect(pickBiggestGapPosition([a, b, c, d])?.fen).toBe('B');
        // Same max percent: prefer lower ply
        const b2 = pos('B2', 2, 9, [gap('x', 63)]);
        expect(pickBiggestGapPosition([b, b2])?.fen).toBe('B2');
    });

    it('picks first by lowest ply then order', () => {
        expect(pickFirstGapPosition([b, a, c])?.fen).toBe('A');
        expect(pickFirstGapPosition([c, b])?.fen).toBe('B'); // same ply, earlier order
    });

    it('picks next gap along the mainline fen list', () => {
        expect(pickNextGapInLine([a, b, c], ['B', 'C'])?.fen).toBe('B');
        expect(pickNextGapInLine([a, b, c], ['C'])?.fen).toBe('C');
        expect(pickNextGapInLine([a, b, c], ['D', 'C'])?.fen).toBe('C');
        expect(pickNextGapInLine([a, b, c], ['D'])).toBeUndefined();
        expect(pickNextGapInLine([a, b, c], [])).toBeUndefined();
    });
});
