import { StoredGameResult } from '@jackstenglein/chess-dojo-common/src/gameResults/api';
import {
    ChesscomArchiveGame,
    fromChesscomGame,
    fromLichessGame,
    LICHESS_SPEEDS,
    LichessExportGame,
} from './convert';

const USER_AGENT = 'ChessDojo (https://www.chessdojo.club)';

/** The platform asked us to slow down; the import is retried on a later visit. */
export class RateLimitedError extends Error {}
/** The platform has no such account. */
export class AccountNotFoundError extends Error {}

/** A batch of imported games and the cursor to continue from. */
export interface ImportBatch {
    results: StoredGameResult[];
    cursor: number;
}

/**
 * Callbacks the importers report to as they go. `onBatch` is awaited, so it can save
 * progress; `shouldStop` is checked between games and ends the import early.
 */
export interface ImportCallbacks {
    onBatch: (batch: ImportBatch) => Promise<void>;
    shouldStop: () => boolean;
}

function checkResponse(resp: Response, username: string) {
    if (resp.status === 429) throw new RateLimitedError('rate limited');
    if (resp.status === 404) throw new AccountNotFoundError(`no account ${username}`);
    if (!resp.ok) throw new Error(`request failed with status ${resp.status}`);
}

/** Lichess streams this many games per batch saved. */
const LICHESS_BATCH = 300;

/**
 * Imports a Lichess account's rapid and classical games created after `cursor`, oldest first,
 * reporting them in batches. Lichess streams about 20 games a second.
 * @returns Whether the whole history up to now was imported (false if stopped early).
 */
export async function importLichess(
    username: string,
    cursor: number,
    callbacks: ImportCallbacks,
): Promise<boolean> {
    const params = new URLSearchParams({
        since: String(cursor > 0 ? cursor + 1 : 0),
        perfType: LICHESS_SPEEDS.join(','),
        sort: 'dateAsc',
        moves: 'false',
        pgnInJson: 'false',
        opening: 'true',
        clocks: 'false',
        evals: 'false',
    });
    const abort = new AbortController();
    const resp = await fetch(
        `https://lichess.org/api/games/user/${encodeURIComponent(username)}?${params}`,
        {
            headers: { Accept: 'application/x-ndjson', 'User-Agent': USER_AGENT },
            signal: abort.signal,
        },
    );
    checkResponse(resp, username);
    if (!resp.body) return true;

    let batch: StoredGameResult[] = [];
    let batchCursor = cursor;
    const flush = async () => {
        if (batchCursor === cursor && batch.length === 0) return;
        await callbacks.onBatch({ results: batch, cursor: batchCursor });
        cursor = batchCursor;
        batch = [];
    };

    const decoder = new TextDecoder();
    let buffered = '';
    try {
        for await (const chunk of resp.body as unknown as AsyncIterable<Uint8Array>) {
            buffered += decoder.decode(chunk, { stream: true });
            let newline: number;
            while ((newline = buffered.indexOf('\n')) >= 0) {
                const line = buffered.slice(0, newline).trim();
                buffered = buffered.slice(newline + 1);
                if (!line) continue;
                const game = JSON.parse(line) as LichessExportGame;
                batchCursor = Math.max(batchCursor, game.createdAt);
                const result = fromLichessGame(game, username);
                if (result) batch.push(result);
                if (batch.length >= LICHESS_BATCH) await flush();
                if (callbacks.shouldStop()) {
                    abort.abort();
                    await flush();
                    return false;
                }
            }
        }
    } finally {
        if (!abort.signal.aborted) abort.abort();
    }
    const last = buffered.trim();
    if (last) {
        const game = JSON.parse(last) as LichessExportGame;
        batchCursor = Math.max(batchCursor, game.createdAt);
        const result = fromLichessGame(game, username);
        if (result) batch.push(result);
    }
    await flush();
    return true;
}

async function getJson<T>(url: string, username: string): Promise<T> {
    const resp = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    checkResponse(resp, username);
    return (await resp.json()) as T;
}

/**
 * Imports a Chess.com account's rapid games one monthly archive at a time, starting with the
 * month of `cursor` (games already stored from that month are merged, not duplicated).
 * @returns Whether the whole history up to now was imported (false if stopped early).
 */
export async function importChesscom(
    username: string,
    cursor: number,
    callbacks: ImportCallbacks,
): Promise<boolean> {
    const base = `https://api.chess.com/pub/player/${encodeURIComponent(username.toLowerCase())}`;
    const { archives = [] } = await getJson<{ archives?: string[] }>(
        `${base}/games/archives`,
        username,
    );

    const start = cursor > 0 ? new Date(cursor) : undefined;
    const startMonth = start ? start.getUTCFullYear() * 100 + start.getUTCMonth() + 1 : 0;
    for (const url of archives) {
        const match = /\/games\/(\d{4})\/(\d{2})$/.exec(url);
        if (!match || Number(match[1]) * 100 + Number(match[2]) < startMonth) continue;

        const { games = [] } = await getJson<{ games?: ChesscomArchiveGame[] }>(url, username);
        let monthCursor = cursor;
        const results: StoredGameResult[] = [];
        for (const game of games) {
            monthCursor = Math.max(monthCursor, game.end_time * 1000);
            const result = fromChesscomGame(game, username);
            if (result) results.push(result);
        }
        await callbacks.onBatch({ results, cursor: monthCursor });
        cursor = monthCursor;
        if (callbacks.shouldStop() && url !== archives[archives.length - 1]) return false;
    }
    return true;
}
