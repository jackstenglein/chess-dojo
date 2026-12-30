import {
    DOJO_DRILLS,
    DOJO_DRILLS_LEVELS,
    DojoDrillsCohortStats,
    DojoDrillsEvent,
    DojoDrillsPuzzleStats,
    DojoDrillsStats,
    DrillUsage,
    VISION_RUNS,
    VisionRun,
    VisionRunStats,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/api';

/** A saved event: what the player did, on which UTC day, and who they are. */
export type EventRow = Omit<DojoDrillsEvent, 'id'> & {
    day: string;
    username: string;
    /** The player's cohort at the time. Saved with results: puzzles, finished sets and runs. */
    cohort?: string;
};

/** How many of the most failed puzzles are listed, and how many tries they need. */
const HARDEST_COUNT = 20;
const HARDEST_MIN_TRIES = 3;

/**
 * Returns the last UTC days, oldest first, ending today.
 * @param days How many days, today included.
 * @param now The current time.
 */
export function lastDays(days: number, now: Date): string[] {
    const today = Date.parse(now.toISOString().slice(0, 10));
    return Array.from({ length: days }, (_, i) =>
        new Date(today - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10),
    );
}

const playersOf = (rows: EventRow[]) => new Set(rows.map((r) => r.username)).size;
const minutesOf = (rows: EventRow[]) =>
    Math.round(rows.reduce((sum, r) => sum + (r.type === 'time' ? (r.ms ?? 0) : 0), 0) / 60_000);

function median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
}

/** Adds up finished puzzles. */
function puzzleStats(puzzles: EventRow[]): DojoDrillsPuzzleStats {
    const solved = puzzles.filter((r) => r.result === 'solved');
    return {
        players: playersOf(puzzles),
        puzzles: puzzles.length,
        solved: solved.length,
        skipped: puzzles.filter((r) => r.result === 'skipped').length,
        clean: solved.filter((r) => !r.misses && !r.hint && !r.peeks).length,
        medianMs: median(solved.flatMap((r) => r.ms ?? [])),
    };
}

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

const byCohort = (a: { cohort: string }, b: { cohort: string }) =>
    parseInt(a.cohort) - parseInt(b.cohort);

/** How much each drill is used, the one with the most time first. Unused drills are left out. */
function drillUsage(rows: EventRow[]): DrillUsage[] {
    return [...DOJO_DRILLS, ...VISION_RUNS]
        .map((drill) => {
            const own = rows.filter((r) => r.drill === drill || r.run === drill);
            return {
                drill,
                players: playersOf(own),
                opened: own.filter((r) => r.type === 'drill').length,
                finished: own.filter((r) => r.type === 'puzzle' || r.type === 'run').length,
                minutes: minutesOf(own),
            };
        })
        .filter((u) => u.players > 0)
        .sort((a, b) => b.minutes - a.minutes || b.finished - a.finished);
}

/** How each cohort did in a drill, apart for hard mode and for coordinates. */
function cohortStats(puzzles: EventRow[]): DojoDrillsCohortStats[] {
    const groups = new Map<string, EventRow[]>();
    for (const r of puzzles) {
        if (!r.cohort) continue;
        const key = `${r.cohort}#${!!r.hard}#${!!r.coords}`;
        groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    return [...groups.values()]
        .map((rows) => {
            const { players, puzzles, medianMs } = puzzleStats(rows);
            const shares = [...new Set(rows.map((r) => r.username))].map((username) => {
                const own = puzzleStats(rows.filter((r) => r.username === username));
                return own.clean / own.puzzles;
            });
            return {
                cohort: rows[0].cohort ?? '',
                hard: !!rows[0].hard,
                coords: !!rows[0].coords,
                players,
                puzzles,
                clean: Math.round(100 * mean(shares)),
                medianMs,
            };
        })
        .sort(
            (a, b) =>
                byCohort(a, b) ||
                Number(a.hard) - Number(b.hard) ||
                Number(a.coords) - Number(b.coords),
        );
}

/** Averages the timed runs of a drill by cohort, apart for each run length and for coordinates. */
function runStats(rows: EventRow[], run: VisionRun): VisionRunStats[] {
    const counted = rows.filter((r) => r.type === 'run' && r.run === run && r.timed);
    const lengths = new Set(counted.flatMap((r) => r.seconds ?? []));
    return [...lengths]
        .sort((a, b) => a - b)
        .flatMap((seconds) =>
            [false, true].map((coords) => lengthStats(counted, run, seconds, coords)),
        )
        .filter((s) => s.runs > 0);
}

function lengthStats(
    counted: EventRow[],
    run: VisionRun,
    seconds: number,
    coords: boolean,
): VisionRunStats {
    const runs = counted.filter((r) => r.seconds === seconds && !!r.coords === coords);
    const scores = new Map<string, Map<string, number[]>>();
    for (const r of runs) {
        if (!r.cohort || r.score === undefined) continue;
        const players = scores.get(r.cohort) ?? new Map<string, number[]>();
        players.set(r.username, [...(players.get(r.username) ?? []), r.score]);
        scores.set(r.cohort, players);
    }
    return {
        run,
        seconds,
        coords,
        players: playersOf(runs),
        runs: runs.length,
        cohorts: [...scores]
            .map(([cohort, players]) => ({
                cohort,
                players: players.size,
                runs: [...players.values()].flat().length,
                average: Math.round(10 * mean([...players.values()].map(mean))) / 10,
            }))
            .sort(byCohort),
    };
}

/**
 * Adds up the saved events of a range of days.
 * @param rows Every event saved on those days.
 * @param days How many days, today included.
 * @param now The current time.
 */
export function buildStats(rows: EventRow[], days: number, now: Date): DojoDrillsStats {
    const byDay = new Map<string, EventRow[]>(lastDays(days, now).map((d) => [d, []]));
    const daysOf = new Map<string, Set<string>>();
    for (const row of rows) {
        byDay.get(row.day)?.push(row);
        daysOf.set(row.username, (daysOf.get(row.username) ?? new Set()).add(row.day));
    }

    const puzzles = rows.filter((r) => r.type === 'puzzle');
    const tries = new Map<string, DojoDrillsStats['hardest'][number]>();
    for (const r of puzzles) {
        if (!r.drill || !r.puzzleId) continue;
        const key = `${r.drill}#${r.puzzleId}`;
        const entry = tries.get(key) ?? {
            drill: r.drill,
            puzzleId: r.puzzleId,
            rating: r.rating ?? 0,
            tries: 0,
            failed: 0,
        };
        entry.tries++;
        if (r.result !== 'solved') entry.failed++;
        tries.set(key, entry);
    }

    return {
        days,
        generatedAt: now.toISOString(),
        players: daysOf.size,
        returning: [...daysOf.values()].filter((d) => d.size > 1).length,
        puzzles: puzzles.length,
        minutes: minutesOf(rows),
        daily: [...byDay].map(([date, list]) => ({
            date,
            players: playersOf(list),
            puzzles: list.filter((r) => r.type === 'puzzle').length,
            minutes: minutesOf(list),
        })),
        usage: drillUsage(rows),
        drills: DOJO_DRILLS.map((drill) => {
            const own = rows.filter((r) => r.drill === drill);
            const ofType = (type: EventRow['type']) => own.filter((r) => r.type === type);
            const done = ofType('puzzle');
            return {
                drill,
                ...puzzleStats(done),
                players: playersOf(own),
                setsStarted: ofType('setStart').length,
                setsFinished: ofType('setEnd').length,
                setsCleared: ofType('setEnd').filter((r) => r.cleared).length,
                analyzed: ofType('analyze').length,
                listened: ofType('listen').length,
                levels: Array.from({ length: DOJO_DRILLS_LEVELS }, (_, i) => ({
                    level: i + 1,
                    ...puzzleStats(done.filter((r) => r.level === i + 1)),
                })),
                cohorts: cohortStats(done),
            };
        }),
        runs: VISION_RUNS.flatMap((run) => runStats(rows, run)),
        hardest: [...tries.values()]
            .filter((p) => p.tries >= HARDEST_MIN_TRIES && p.failed > 0)
            .sort((a, b) => b.failed / b.tries - a.failed / a.tries || b.tries - a.tries)
            .slice(0, HARDEST_COUNT),
    };
}
