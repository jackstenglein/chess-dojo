import { DateTime } from 'luxon';

const STORAGE_KEY = 'annotationTime';
const CARRIED_KEY_PREFIX = 'annotationTime:carried:';
const MS_PER_MINUTE = 60_000;

/** Fired on the window when a visit to a game ends, so that its time is logged right away. */
export const ANNOTATION_VISIT_END_EVENT = 'annotationVisitEnd';

/** Time spent annotating a game on one day which is not logged yet. */
export interface PendingTime {
    username: string;
    gameId: string;
    notes: string;
    /** The local day the time was spent, in ISO format. */
    day: string;
    /** When the latest of the time was spent, in milliseconds since the epoch. */
    at: number;
    ms: number;
}

type PendingTimes = Record<string, PendingTime>;

/*
 * Kept in local storage, so that time is not lost if the page closes before it is logged,
 * short visits add up, and tabs share it. Each change reads the storage again.
 */
function read(): PendingTimes {
    try {
        return (JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') ?? {}) as PendingTimes;
    } catch {
        return {};
    }
}

function write(times: PendingTimes) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(times));
    } catch {
        // Storage can be full or turned off.
    }
}

/** Adds time spent annotating a game. */
export function addAnnotationTime(
    time: Pick<PendingTime, 'username' | 'gameId' | 'notes' | 'ms'>,
    now = Date.now(),
) {
    if (time.ms <= 0) {
        return;
    }
    const day = DateTime.fromMillis(now).toISODate() ?? '';
    const key = `${time.username}/${time.gameId}/${day}`;
    const times = read();
    write({ ...times, [key]: { ...time, day, at: now, ms: (times[key]?.ms ?? 0) + time.ms } });
}

/**
 * Returns the user's time that is ready to be logged, by key. Less than a minute from an
 * earlier day can no longer grow and is removed.
 */
export function listAnnotationTimes(
    username: string,
    minimumMinutes: number,
    now = Date.now(),
): [string, PendingTime][] {
    const today = DateTime.fromMillis(now).toISODate();
    const times = read();
    const kept = Object.entries(times).filter(
        ([, time]) => time.day === today || time.ms >= MS_PER_MINUTE,
    );
    if (kept.length < Object.keys(times).length) {
        write(Object.fromEntries(kept));
    }
    return kept.filter(
        ([, time]) => time.username === username && time.ms >= minimumMinutes * MS_PER_MINUTE,
    );
}

/** Removes and returns the whole minutes saved under the key. Leftover seconds stay. */
export function takeAnnotationMinutes(key: string): number {
    const times = read();
    const time = times[key];
    if (!time) {
        return 0;
    }
    const minutes = Math.floor(time.ms / MS_PER_MINUTE);
    write({ ...times, [key]: { ...time, ms: time.ms - minutes * MS_PER_MINUTE } });
    return minutes;
}

/** Puts back minutes that could not be logged. */
export function returnAnnotationMinutes(key: string, time: PendingTime, minutes: number) {
    const times = read();
    const ms = (times[key]?.ms ?? 0) + minutes * MS_PER_MINUTE;
    write({ ...times, [key]: { ...time, ...times[key], ms } });
}

/** Time spent on a game that is not in My Games, or was not when the time was spent. */
export interface CarriedTime {
    ms: number;
    /** Whether the user annotated the game in that time. */
    edited: boolean;
}

let unsavedTime: CarriedTime | undefined;

/** Sets the time spent on the open, unsaved game. */
export function setUnsavedTime(time: CarriedTime | undefined) {
    unsavedTime = time;
}

/**
 * Moves the time spent on the unsaved game to the game it was saved as.
 * @param game The details of the saved game.
 * @param inMyGames Whether the game was saved directly to the user's My Games.
 */
export function claimUnsavedTime(
    game: Pick<PendingTime, 'username' | 'gameId' | 'notes'>,
    inMyGames: boolean,
) {
    const time = unsavedTime;
    unsavedTime = undefined;
    if (!time) {
        return;
    }
    const carried = { ...time };
    if (inMyGames && time.edited) {
        addAnnotationTime({ ...game, ms: time.ms });
        carried.ms = 0;
    }
    try {
        sessionStorage.setItem(CARRIED_KEY_PREFIX + game.gameId, JSON.stringify(carried));
    } catch {
        // Storage can be full or turned off.
    }
}

/** Removes and returns the time carried over to the game from before it was saved. */
export function takeCarriedTime(gameId: string): CarriedTime {
    const none = { ms: 0, edited: false };
    try {
        const key = CARRIED_KEY_PREFIX + gameId;
        const value = sessionStorage.getItem(key);
        sessionStorage.removeItem(key);
        return value ? (JSON.parse(value) as CarriedTime) : none;
    } catch {
        return none;
    }
}
