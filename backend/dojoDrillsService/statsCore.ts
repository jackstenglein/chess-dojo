import {
    DOJO_DRILLS,
    DOJO_DRILLS_LEVELS,
    DojoDrillsEvent,
    DojoDrillsPuzzleStats,
    DojoDrillsStats,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/api';

/** A saved event: what the player did, on which UTC day, and who they are. */
export type EventRow = Omit<DojoDrillsEvent, 'id'> & { day: string; username: string };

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
            };
        }),
        hardest: [...tries.values()]
            .filter((p) => p.tries >= HARDEST_MIN_TRIES && p.failed > 0)
            .sort((a, b) => b.failed / b.tries - a.failed / a.tries || b.tries - a.tries)
            .slice(0, HARDEST_COUNT),
    };
}
