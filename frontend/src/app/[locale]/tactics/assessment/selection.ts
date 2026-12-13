import { Area } from './model';

/** A pack puzzle: id, FEN before the opponent's move, moves in UCI (opponent's first), rating. */
export type PackPuzzle = [id: string, fen: string, moves: string, rating: number];

export type AssessmentPack = Record<Area, PackPuzzle[]> & { source: string };

export interface AssessmentPuzzle {
    id: string;
    area: Area;
    fen: string;
    /** The opponent's move first, then the solution. */
    moves: string[];
    rating: number;
    /** Moves the visitor has to find. */
    solverMoves: number;
}

/** The windows to search around the target rating, in order. */
const WINDOWS = [50, 100, 200, 400];

export function toPuzzle(area: Area, [id, fen, moves, rating]: PackPuzzle): AssessmentPuzzle {
    const line = moves.split(' ');
    return { id, area, fen, moves: line, rating, solverMoves: Math.floor(line.length / 2) };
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
    const available = pack[area].filter(([id]) => !used.has(id));
    if (available.length === 0) {
        return undefined;
    }
    for (const window of WINDOWS) {
        const near = available.filter(([, , , rating]) => Math.abs(rating - target) <= window);
        if (near.length > 0) {
            const index = Math.min(near.length - 1, Math.floor(random() * near.length));
            return toPuzzle(area, near[index]);
        }
    }
    const closest = available.reduce((best, puzzle) =>
        Math.abs(puzzle[3] - target) < Math.abs(best[3] - target) ? puzzle : best,
    );
    return toPuzzle(area, closest);
}

/** Loads the pack, a separate chunk fetched when a visitor starts the test. */
export async function loadPack(): Promise<AssessmentPack> {
    const pack = await import('./pack.json');
    return pack.default as unknown as AssessmentPack;
}
