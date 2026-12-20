import { Area, referenceSeconds, TestKind, TimeCurve } from './model';

/**
 * A pack puzzle: id, FEN before the opponent's move, moves in UCI (opponent's first),
 * rating, and the median seconds Dojoers took to solve it, when enough did.
 */
export type PackPuzzle = [
    id: string,
    fen: string,
    moves: string,
    rating: number,
    referenceSeconds?: number,
];

/** A test's pack: the puzzles of each of its areas. */
export type AssessmentPack = Partial<Record<Area, PackPuzzle[]>> & {
    source: string;
    /** Dojoers' solve times by rating, when the pack was built with their stats. */
    timeCurve?: TimeCurve | null;
};

export interface AssessmentPuzzle {
    id: string;
    area: Area;
    fen: string;
    /** The opponent's move first, then the solution. */
    moves: string[];
    rating: number;
    /** Moves the visitor has to find. */
    solverMoves: number;
    /** The time a solve is measured against, in seconds. */
    referenceSeconds: number;
}

/** The windows to search around the target rating, in order. */
const WINDOWS = [50, 100, 200, 400];

export function toPuzzle(
    area: Area,
    [id, fen, moves, rating, reference]: PackPuzzle,
    curve?: TimeCurve | null,
): AssessmentPuzzle {
    const line = moves.split(' ');
    const solverMoves = Math.floor(line.length / 2);
    return {
        id,
        area,
        fen,
        moves: line,
        rating,
        solverMoves,
        referenceSeconds: reference ?? referenceSeconds(rating, solverMoves, curve ?? undefined),
    };
}

/**
 * Picks a puzzle of the area near the target rating, at random inside the narrowest
 * window that has one, and never one already given. Falls back to the closest puzzle
 * left, so the test cannot run dry.
 */
export function pickPuzzle(
    pack: AssessmentPack,
    area: Area,
    target: number,
    usedIds: Iterable<string>,
    random: () => number = Math.random,
): AssessmentPuzzle | undefined {
    const used = new Set(usedIds);
    const available = (pack[area] ?? []).filter(([id]) => !used.has(id));
    if (available.length === 0) {
        return undefined;
    }
    for (const window of WINDOWS) {
        const near = available.filter(([, , , rating]) => Math.abs(rating - target) <= window);
        if (near.length > 0) {
            const index = Math.min(near.length - 1, Math.floor(random() * near.length));
            return toPuzzle(area, near[index], pack.timeCurve);
        }
    }
    const closest = available.reduce((best, puzzle) =>
        Math.abs(puzzle[3] - target) < Math.abs(best[3] - target) ? puzzle : best,
    );
    return toPuzzle(area, closest, pack.timeCurve);
}

/** Loads a test's pack, a separate chunk fetched when a visitor starts that test. */
export async function loadPack(test: TestKind): Promise<AssessmentPack> {
    const pack =
        test === 'openings'
            ? await import('./pack-openings.json')
            : test === 'endgames'
              ? await import('./pack-endgames.json')
              : await import('./pack.json');
    return pack.default as unknown as AssessmentPack;
}

/** The puzzle of the area with this id, or undefined when the pack no longer has it. */
export function findPuzzle(
    pack: AssessmentPack,
    area: Area,
    id: string,
): AssessmentPuzzle | undefined {
    const entry = pack[area]?.find(([entryId]) => entryId === id);
    return entry ? toPuzzle(area, entry, pack.timeCurve) : undefined;
}
