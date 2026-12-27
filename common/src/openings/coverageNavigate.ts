import type { CoverageGap } from './coverage';

/** A repertoire position that has been scanned for coverage gaps. */
export interface CoveragePosition {
    fen: string;
    ply: number;
    /** Discovery index from a mainline-first tree walk (lower = earlier). */
    order: number;
    gaps: CoverageGap[];
}

/** Max percent among gaps at a position (0 if none). */
export function maxGapPercent(position: CoveragePosition): number {
    if (position.gaps.length === 0) {
        return 0;
    }
    return Math.max(...position.gaps.map((g) => g.percent));
}

/**
 * Position whose single largest uncovered gap has the highest percent.
 * Ties: lower ply, then earlier tree order.
 */
export function pickBiggestGapPosition(
    positions: CoveragePosition[],
): CoveragePosition | undefined {
    const withGaps = positions.filter((p) => p.gaps.length > 0);
    if (withGaps.length === 0) {
        return undefined;
    }
    return withGaps.reduce((best, cur) => {
        const bestPct = maxGapPercent(best);
        const curPct = maxGapPercent(cur);
        if (curPct !== bestPct) {
            return curPct > bestPct ? cur : best;
        }
        if (cur.ply !== best.ply) {
            return cur.ply < best.ply ? cur : best;
        }
        return cur.order < best.order ? cur : best;
    });
}

/**
 * Earliest position with gaps: lowest ply, then mainline/variation discovery order.
 */
export function pickFirstGapPosition(positions: CoveragePosition[]): CoveragePosition | undefined {
    const withGaps = positions.filter((p) => p.gaps.length > 0);
    if (withGaps.length === 0) {
        return undefined;
    }
    return withGaps.reduce((best, cur) => {
        if (cur.ply !== best.ply) {
            return cur.ply < best.ply ? cur : best;
        }
        return cur.order < best.order ? cur : best;
    });
}

/**
 * Next gap position along a mainline fen sequence after the current position.
 * `lineFensAfterCurrent` should omit the current fen and list later opponent-to-move fens
 * in mainline order.
 */
export function pickNextGapInLine(
    positions: CoveragePosition[],
    lineFensAfterCurrent: string[],
): CoveragePosition | undefined {
    if (lineFensAfterCurrent.length === 0) {
        return undefined;
    }
    // Callers pass already-normalized FENs from the repertoire scan / mainline walk.
    const byFen = new Map(positions.filter((p) => p.gaps.length > 0).map((p) => [p.fen, p]));
    for (const fen of lineFensAfterCurrent) {
        const hit = byFen.get(fen);
        if (hit) {
            return hit;
        }
    }
    return undefined;
}
