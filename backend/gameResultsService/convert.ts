import {
    GameOutcome,
    StoredGameResult,
} from '@jackstenglein/chess-dojo-common/src/gameResults/api';

/** Lichess speeds the Results tab shows. Requested via perfType, re-checked on read. */
export const LICHESS_SPEEDS = ['rapid', 'classical'] as const;

/** The fields of a Lichess export game (JSON, moves off) that are used here. */
export interface LichessExportGame {
    id: string;
    rated?: boolean;
    variant?: string;
    speed: string;
    createdAt: number;
    lastMoveAt?: number;
    status: string;
    winner?: 'white' | 'black';
    players: Record<
        'white' | 'black',
        { user?: { id: string; name: string }; rating?: number; aiLevel?: number }
    >;
    opening?: { eco?: string; name?: string };
    clock?: { initial: number; increment: number };
}

const LICHESS_ABANDONED_STATUSES = new Set(['aborted', 'noStart', 'created', 'started']);

/**
 * Converts a Lichess game to a stored result from `username`'s point of view.
 * @returns The result, or undefined for games that never really started, other variants or
 * speeds, and games the user did not play in.
 */
export function fromLichessGame(
    game: LichessExportGame,
    username: string,
): StoredGameResult | undefined {
    if (LICHESS_ABANDONED_STATUSES.has(game.status)) return undefined;
    if (game.variant && game.variant !== 'standard') return undefined;
    if (!(LICHESS_SPEEDS as readonly string[]).includes(game.speed)) return undefined;

    const id = username.toLowerCase();
    let color: 'white' | 'black';
    if (game.players.white.user?.id === id) color = 'white';
    else if (game.players.black.user?.id === id) color = 'black';
    else return undefined;

    const me = game.players[color];
    const opponent = game.players[color === 'white' ? 'black' : 'white'];
    const outcome: GameOutcome = !game.winner ? 'draw' : game.winner === color ? 'win' : 'loss';

    return {
        id: game.id,
        url: `https://lichess.org/${game.id}`,
        date: game.lastMoveAt ?? game.createdAt,
        opponent:
            opponent.user?.name ??
            (opponent.aiLevel ? `Stockfish AI (${opponent.aiLevel})` : 'Anonymous'),
        opponentRating: opponent.rating,
        myRating: me.rating,
        color,
        outcome,
        timeClass: game.speed,
        rated: game.rated,
        timeControl: game.clock ? `${game.clock.initial}+${game.clock.increment}` : undefined,
        opening: game.opening ? { eco: game.opening.eco, name: game.opening.name } : undefined,
        termination: game.status,
    };
}

/** The fields of a Chess.com archive game that are used here. */
export interface ChesscomArchiveGame {
    url: string;
    uuid: string;
    pgn?: string;
    time_control: string;
    end_time: number;
    rated?: boolean;
    time_class: string;
    rules: string;
    eco?: string;
    white: { username: string; rating?: number; result: string };
    black: { username: string; rating?: number; result: string };
}

/** Chess.com time classes the Results tab shows (Chess.com has no classical class). */
export const CHESSCOM_TIME_CLASSES = ['rapid'] as const;

const CHESSCOM_DRAW_RESULTS = new Set([
    'agreed',
    'repetition',
    'insufficient',
    'stalemate',
    '50move',
    'timevsinsufficient',
]);

/**
 * Reads a PGN tag's value from a Chess.com PGN header.
 * @param pgn The PGN.
 * @param tag The tag name, e.g. ECO.
 */
function pgnTag(pgn: string | undefined, tag: string): string | undefined {
    if (!pgn) return undefined;
    const match = new RegExp(`^\\[${tag} "([^"]*)"\\]`, 'm').exec(pgn);
    return match?.[1] || undefined;
}

/**
 * Turns a Chess.com opening URL into a name, e.g.
 * https://www.chess.com/openings/Closed-Sicilian-Defense-Grand-Prix-Attack-3...g6-4.Bc4
 * becomes "Closed Sicilian Defense Grand Prix Attack". The move list at the end is dropped.
 * @param url The opening URL.
 */
export function chesscomOpeningName(url: string | undefined): string | undefined {
    const slug = url?.split('/openings/')[1]?.split(/[?#]/)[0];
    if (!slug) return undefined;
    const words: string[] = [];
    for (const word of decodeURIComponent(slug).split('-')) {
        if (/^\d/.test(word)) break;
        if (word) words.push(word);
    }
    return words.length ? words.join(' ') : undefined;
}

/**
 * Converts a Chess.com game to a stored result from `username`'s point of view.
 * @returns The result, or undefined for other variants or time classes, and games the user
 * did not play in.
 */
export function fromChesscomGame(
    game: ChesscomArchiveGame,
    username: string,
): StoredGameResult | undefined {
    if (game.rules !== 'chess') return undefined;
    if (!(CHESSCOM_TIME_CLASSES as readonly string[]).includes(game.time_class)) return undefined;

    const name = username.toLowerCase();
    let color: 'white' | 'black';
    if (game.white.username.toLowerCase() === name) color = 'white';
    else if (game.black.username.toLowerCase() === name) color = 'black';
    else return undefined;

    const me = game[color];
    const opponent = game[color === 'white' ? 'black' : 'white'];
    let outcome: GameOutcome;
    if (me.result === 'win') outcome = 'win';
    else if (CHESSCOM_DRAW_RESULTS.has(me.result)) outcome = 'draw';
    else outcome = 'loss';

    const eco = pgnTag(game.pgn, 'ECO');
    const openingName = chesscomOpeningName(pgnTag(game.pgn, 'ECOUrl') ?? game.eco);

    return {
        id: game.uuid,
        url: game.url,
        date: game.end_time * 1000,
        opponent: opponent.username,
        opponentRating: opponent.rating,
        myRating: me.rating,
        color,
        outcome,
        timeClass: game.time_class,
        rated: game.rated,
        timeControl: game.time_control,
        opening: eco || openingName ? { eco, name: openingName } : undefined,
        // The side that did not win says how it ended (checkmated, resigned, agreed…).
        termination: outcome === 'win' ? opponent.result : me.result,
    };
}

/**
 * Merges newly imported results into the stored ones: one entry per game id (the newer copy
 * wins), oldest first.
 */
export function mergeResults(
    stored: StoredGameResult[],
    added: StoredGameResult[],
): StoredGameResult[] {
    const byId = new Map<string, StoredGameResult>();
    for (const r of stored) byId.set(r.id, r);
    for (const r of added) byId.set(r.id, r);
    return [...byId.values()].sort((a, b) => a.date - b.date);
}
