import { RatingSystem } from '../database/ratingSystem';

/** Online platforms whose games are imported for the profile Results tab. */
export type GameResultPlatform = RatingSystem.Lichess | RatingSystem.Chesscom;

export type GameOutcome = 'win' | 'loss' | 'draw';

/**
 * One finished rapid or classical game, from the member's point of view. Only the result and
 * game details are stored, not the moves. `id` is the platform's own game id (Lichess game id,
 * Chess.com game uuid), so full PGNs can be fetched for these games later if needed.
 */
export interface StoredGameResult {
    /** The platform's game id. */
    id: string;
    /** Link to the game on the platform. */
    url: string;
    /** Unix ms timestamp the game ended. */
    date: number;
    /** The opponent's username, or a description such as "Stockfish AI (5)". */
    opponent: string;
    opponentRating?: number;
    myRating?: number;
    color: 'white' | 'black';
    outcome: GameOutcome;
    /** The platform's speed: rapid or classical. */
    timeClass: string;
    /** Whether the game was rated. */
    rated?: boolean;
    /** Base time and increment in seconds, e.g. "900+10". */
    timeControl?: string;
    /** The opening, when the platform reports it. */
    opening?: { eco?: string; name?: string };
    /**
     * How the game ended, in the platform's own words: Lichess game status (mate, resign,
     * outoftime, draw, stalemate…) or the Chess.com result code of the side that did not win
     * (checkmated, resigned, timeout, agreed, repetition…).
     */
    termination?: string;
}

/**
 * - `ready`: the stored results are up to date.
 * - `importing`: games are being fetched; `results` holds what has been imported so far.
 * - `error`: the last import failed (e.g. the platform rate-limited us); `results` holds what
 *   was imported before it failed, and it is retried on a later visit.
 */
export type GameResultsStatus = 'ready' | 'importing' | 'error';

/** The stored results of one linked online account. */
export interface PlatformGameResults {
    platform: GameResultPlatform;
    /** The account's username on the platform. */
    username: string;
    status: GameResultsStatus;
    /** When the stored results were last brought up to date (ISO 8601). */
    updatedAt?: string;
    /** Rapid and classical games, oldest first. */
    results: StoredGameResult[];
}

/** Response of GET /game-results/{username}. */
export interface GetGameResultsResponse {
    /** One entry per linked account the caller may see. */
    platforms: PlatformGameResults[];
}
