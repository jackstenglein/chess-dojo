/** Fired on the window when a played game has to be logged or its entry updated. */
export const PLAYED_GAME_EVENT = 'playedGame';

const STORAGE_KEY = 'playedGames';
const MAX_ATTEMPTS = 5;
/** Games kept after they are logged, so that opening them again does not check their entry. */
const MAX_LOGGED = 200;

/** How a game should be logged, or undefined if it should not be. */
export interface PlayedGame {
    /** The day the game was played, in ISO format. */
    date: string;
    minutes: number;
    notes: string;
}

export interface PlayedGameRecord {
    username: string;
    gameId: string;
    game?: PlayedGame;
    /** The earliest day the game was logged on, to find its entry. */
    since?: string;
    pending: boolean;
    attempts: number;
    at: number;
}

type Records = Record<string, PlayedGameRecord>;

/*
 * Kept in local storage, so that a change made right before the page closes is logged the next
 * time the site is open. Each change reads the storage again, as tabs share it.
 */
function read(): Records {
    try {
        return (JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') ?? {}) as Records;
    } catch {
        return {};
    }
}

function write(records: Records) {
    const logged = Object.entries(records)
        .filter(([, record]) => !record.pending)
        .sort(([, a], [, b]) => b.at - a.at);
    const removed = new Set(logged.slice(MAX_LOGGED).map(([key]) => key));
    const kept = Object.fromEntries(Object.entries(records).filter(([key]) => !removed.has(key)));
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(kept));
    } catch {
        // Storage can be full or turned off.
    }
}

const getKey = (username: string, gameId: string) => `${username}/${gameId}`;
const isSame = (a?: PlayedGame, b?: PlayedGame) =>
    a?.date === b?.date && a?.minutes === b?.minutes && a?.notes === b?.notes;

/**
 * Sets how a game should be logged. Does nothing if it is already logged that way, or if it
 * should not be logged and never was.
 */
export function setPlayedGame(username: string, gameId: string, game: PlayedGame | undefined) {
    const records = read();
    const key = getKey(username, gameId);
    const old = records[key];
    if (old ? isSame(old.game, game) : !game) {
        return;
    }
    const since = [old?.since, old?.game?.date, game?.date]
        .filter((d) => d !== undefined)
        .sort()[0];
    write({
        ...records,
        [key]: { username, gameId, game, since, pending: true, attempts: 0, at: Date.now() },
    });
    window.dispatchEvent(new Event(PLAYED_GAME_EVENT));
}

/** Returns the user's games that still have to be logged. */
export function listPendingGames(username: string): PlayedGameRecord[] {
    return Object.values(read()).filter(
        (record) =>
            record.pending && record.attempts < MAX_ATTEMPTS && record.username === username,
    );
}

/** Saves the result of logging a game, unless the game changed in the meantime. */
export function finishPlayedGame(record: PlayedGameRecord, success: boolean) {
    const records = read();
    const key = getKey(record.username, record.gameId);
    const current = records[key];
    if (!current || !isSame(current.game, record.game)) {
        return;
    }
    write({
        ...records,
        [key]: { ...current, pending: !success, attempts: current.attempts + 1 },
    });
}
