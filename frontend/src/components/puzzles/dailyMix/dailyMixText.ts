import {
    DailyMixKind,
    DailyMixLevel,
    DailyMixScore,
    DailyMixScorecard,
    localDate,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';

/** The name and the ratings of each set, in Dojo cohort ratings. */
export const LEVEL_TEXT: Record<DailyMixLevel, { name: string; range: string }> = {
    easy: { name: 'Light', range: '0–1400' },
    medium: { name: 'Medium', range: '1400–2000' },
    hard: { name: 'Hard', range: '2000+' },
};

export const KIND_TEXT: Record<DailyMixKind, string> = {
    tactical: 'Tactical',
    positional: 'Positional',
};

/** Formats a time as m:ss, or h:mm:ss from an hour on. */
export function formatTime(ms: number): string {
    const seconds = Math.round(ms / 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const minutes = Math.floor(seconds / 60);
    return minutes < 60
        ? `${minutes}:${pad(seconds % 60)}`
        : `${Math.floor(minutes / 60)}:${pad(minutes % 60)}:${pad(seconds % 60)}`;
}

/** Formats a day (YYYY-MM-DD), e.g. "Dec 27" or, with the weekday, "Sunday, Dec 27". */
export function formatDay(date: string, weekday?: 'long' | 'short'): string {
    return new Date(date).toLocaleDateString('en-US', {
        timeZone: 'UTC',
        month: 'short',
        day: 'numeric',
        weekday,
    });
}

/** Formats the time until a deadline, e.g. "3d 5h" or "5h 12m". */
export function formatTimeLeft(ms: number): string {
    if (ms < 60_000) return 'under a minute';
    const minutes = Math.floor(ms / 60_000);
    const hours = Math.floor(minutes / 60);
    if (hours >= 24) return `${Math.floor(hours / 24)}d ${hours % 24}h`;
    return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

/** Lists days (YYYY-MM-DD, oldest first) as short as possible, e.g. "Dec 27, 29 and Jan 1–3". */
function listDays(days: string[]): string {
    const runs: string[][] = [];
    for (const day of days) {
        const run = runs.at(-1);
        const before = run?.at(-1);
        if (run && before && Date.parse(day) - Date.parse(before) === 86_400_000) run.push(day);
        else runs.push([day]);
    }
    let month = '';
    const name = (day: string) => {
        const sameMonth = day.slice(0, 7) === month;
        month = day.slice(0, 7);
        return sameMonth ? String(Number(day.slice(-2))) : formatDay(day);
    };
    // Two days in a row are listed one by one, and more than that as a range.
    const parts = runs.flatMap((run) =>
        run.length > 2 ? `${name(run[0])}–${name(run[run.length - 1])}` : run.map(name),
    );
    // The last day stays on the line of the "and".
    return parts.length > 1
        ? `${parts.slice(0, -1).join(', ')} and\u00a0${parts.at(-1)}`
        : parts[0];
}

/**
 * Says what has to be finished for the streak.
 * @param missing The days that still have to be played.
 * @param due The day by the end of which they are due.
 * @param today The day it is for the player.
 */
export function streakDeadline(missing: string[], due: string, today: string): string {
    const by =
        due === today ? 'by midnight your time' : `by the end of ${formatDay(due)}, your time`;
    if (missing.length > 1) return `Finish one set each for ${listDays(missing)} ${by}`;
    return missing[0] === today
        ? `Finish a set ${by}`
        : `Finish a set from ${formatDay(missing[0])} ${by}`;
}

/** Returns the day (YYYY-MM-DD) of a result, which has either a day or an exact time. */
export function finishedDay(finished: string): string {
    return finished.length > 10 ? localDate(new Date(finished)) : finished;
}

/** Formats a day (YYYY-MM-DD) as short as possible, e.g. "12/27". */
export function formatShortDay(date: string): string {
    const [, month, day] = date.split('-').map(Number);
    return `${month}/${day}`;
}

/** Formats a score as a percentage, or a dash if there is nothing yet. */
export function formatPercent({ correct, total }: DailyMixScore): string {
    return total ? `${Math.round((correct / total) * 100)}%` : '–';
}

const ORDINALS = new Intl.PluralRules('en', { type: 'ordinal' });
const SUFFIXES: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'st', two: 'nd', few: 'rd' };

/** A place as 1st, 2nd, 3rd, 4th. */
export const formatPlace = (place: number) => `${place}${SUFFIXES[ORDINALS.select(place)] ?? 'th'}`;

export const formatPlayers = (players: number) =>
    `of ${players} ${players === 1 ? 'player' : 'players'}`;

/** A result as it is shared. */
export interface SharedResult extends Pick<DailyMixScorecard, 'marks' | 'correct' | 'ms'> {
    /** The performance rating. */
    rating: number;
    /** The name of the member, or the one a visitor entered. */
    name: string;
    cohort?: string;
    /** The place on the set's leaderboard, for members. */
    rank?: { place: number; players: number };
}

/** The result as text to post anywhere. It gives nothing about the puzzles away. */
export function shareText(
    { marks, correct, ms, rating, rank }: SharedResult,
    date: string,
    level: DailyMixLevel,
    url: string,
): string {
    const row = (list: boolean[]) => list.map((ok) => (ok ? '🟩' : '🟥')).join('');
    const half = marks.length / 2;
    return [
        `Dojo Daily Mix · ${formatDay(date)}`,
        `${LEVEL_TEXT[level].name} (${LEVEL_TEXT[level].range})`,
        `Solved ${correct}/${marks.length} in ${formatTime(ms)}`,
        `Performance rating ${rating}`,
        ...(rank ? [`${formatPlace(rank.place)} ${formatPlayers(rank.players)}`] : []),
        row(marks.slice(0, half)),
        row(marks.slice(half)),
        url,
    ].join('\n');
}
