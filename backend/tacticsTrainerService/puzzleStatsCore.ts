/**
 * Turns Dojoers' saved Tactics Forger progress into per-puzzle stats: how many
 * players met each puzzle, how many solved it on their first try, and how long the
 * solvers took. The /tactics landing page test uses these to judge a visitor's speed
 * against Dojoers who solved the same puzzle.
 *
 * Pure functions only, so they can be tested without DynamoDB. The command that
 * reads the table is puzzleStats.ts.
 */

/**
 * One attempt as the Forger app saves it in a session:
 * [theme, puzzle rating, solved first try (1/0), ms, puzzle id, detail].
 * The detail is missing on old or trimmed attempts.
 */
export type ForgerAttempt = [
    theme: string,
    rating: number,
    ok: number,
    ms: number,
    id: string,
    detail?: {
        /** Time on the puzzle in ms, including time the page was hidden. */
        total?: number;
        /** Time the page was hidden in ms. */
        idle?: number;
        /** Moves the solver had to find. */
        n?: number;
        /** 1 when the player looked at the solution. */
        sol?: number;
        /** When the attempt ended, epoch ms. */
        at?: number;
    } | null,
];

export interface ForgerProgress {
    sessions?: { attempts?: ForgerAttempt[] }[];
}

/** A player's first meeting with a puzzle. */
export interface FirstTry {
    id: string;
    rating: number;
    solved: boolean;
    /** Thinking time in ms, without time the page was hidden. */
    ms: number;
    /** Moves to find, when the attempt recorded it. */
    moves?: number;
}

/** Times past this are someone who walked away, not someone thinking. */
export const MAX_THINK_MS = 10 * 60 * 1000;

/** Every puzzle's first attempt by this player, in the order they played. */
export function firstTries(progress: ForgerProgress): FirstTry[] {
    const seen = new Set<string>();
    const tries: FirstTry[] = [];
    for (const session of progress.sessions ?? []) {
        for (const attempt of session.attempts ?? []) {
            const [, rating, ok, ms, id, detail] = attempt;
            if (!id || seen.has(id)) {
                continue;
            }
            seen.add(id);
            const total =
                typeof detail?.total === 'number'
                    ? detail.total - Math.max(0, detail.idle ?? 0)
                    : ms;
            if (!(total > 0) || total > MAX_THINK_MS || typeof rating !== 'number') {
                continue;
            }
            tries.push({
                id,
                rating,
                solved: ok === 1 && !detail?.sol,
                ms: Math.round(total),
                moves: typeof detail?.n === 'number' && detail.n > 0 ? detail.n : undefined,
            });
        }
    }
    return tries;
}

function median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** [players who met it, solved first try, median solve ms or null] */
export type PuzzleStat = [attempts: number, solved: number, medianSolveMs: number | null];

/** Collects first tries puzzle by puzzle as players' progress is read. */
export class PuzzleStatsCollector {
    private byPuzzle = new Map<string, { attempts: number; solveMs: number[] }>();
    /** Solve times per move, by 100-point rating band, for the curve. */
    private byBand = new Map<number, number[]>();
    players = 0;
    attempts = 0;

    add(progress: ForgerProgress) {
        const tries = firstTries(progress);
        if (tries.length === 0) {
            return;
        }
        this.players++;
        for (const attempt of tries) {
            this.attempts++;
            const entry = this.byPuzzle.get(attempt.id) ?? { attempts: 0, solveMs: [] };
            entry.attempts++;
            if (attempt.solved) {
                entry.solveMs.push(attempt.ms);
                if (attempt.moves) {
                    const band = Math.floor(attempt.rating / 100) * 100;
                    const list = this.byBand.get(band) ?? [];
                    list.push(attempt.ms / attempt.moves);
                    this.byBand.set(band, list);
                }
            }
            this.byPuzzle.set(attempt.id, entry);
        }
    }

    /** Stats for every puzzle met by at least `minAttempts` players. */
    puzzles(minAttempts = 1): Record<string, PuzzleStat> {
        const result: Record<string, PuzzleStat> = {};
        for (const [id, entry] of [...this.byPuzzle].sort(([a], [b]) => a.localeCompare(b))) {
            if (entry.attempts < minAttempts) {
                continue;
            }
            result[id] = [
                entry.attempts,
                entry.solveMs.length,
                entry.solveMs.length ? Math.round(median(entry.solveMs)) : null,
            ];
        }
        return result;
    }

    /** The median solve time per move in each rating band with enough solves. */
    bands(minSolves = 20): { rating: number; msPerMove: number; solves: number }[] {
        return [...this.byBand]
            .filter(([, values]) => values.length >= minSolves)
            .sort(([a], [b]) => a - b)
            .map(([band, values]) => ({
                rating: band + 50,
                msPerMove: Math.round(median(values)),
                solves: values.length,
            }));
    }
}

export interface TimeCurve {
    /** Median solve time per move at puzzle rating 1500, in ms. */
    moveMs: number;
    /** Rating points over which the time doubles. */
    doubleEvery: number;
}

/**
 * Fits time per move = moveMs × 2^((rating − 1500) / doubleEvery) to the band
 * medians, by least squares on the log of the time, each band weighted by its
 * solves. The same shape as the Forger's own typical-time rule. Undefined when
 * there are too few bands or times do not grow with rating.
 */
export function fitTimeCurve(
    bands: { rating: number; msPerMove: number; solves: number }[],
): TimeCurve | undefined {
    if (bands.length < 3) {
        return undefined;
    }
    const weight = bands.reduce((sum, band) => sum + band.solves, 0);
    const xs = bands.map((band) => band.rating - 1500);
    const ys = bands.map((band) => Math.log2(band.msPerMove));
    const mean = (values: number[]) =>
        values.reduce((sum, value, i) => sum + value * bands[i].solves, 0) / weight;
    const mx = mean(xs);
    const my = mean(ys);
    const sxx = bands.reduce((sum, band, i) => sum + band.solves * (xs[i] - mx) ** 2, 0);
    const sxy = bands.reduce((sum, band, i) => sum + band.solves * (xs[i] - mx) * (ys[i] - my), 0);
    const slope = sxy / sxx;
    if (!(slope > 0)) {
        return undefined;
    }
    const intercept = my - slope * mx;
    return { moveMs: Math.round(2 ** intercept), doubleEvery: Math.round(1 / slope) };
}
