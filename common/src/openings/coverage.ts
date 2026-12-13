import { Chess, Move } from '@jackstenglein/chess';
import {
    COVERAGE_MIN_GAMES,
    COVERAGE_X_PERCENT,
    coverageMaxPlyForCohort,
} from './config';
import { ignoredGapKey, OpeningColor } from './database';
import { normalizeOpeningFen, siblingMoves } from './pgnStats';

/** Lichess explorer move counts needed for gap detection. */
export interface CoverageExplorerMove {
    san: string;
    white: number;
    black: number;
    draws: number;
}

/** A coverage gap: popular opponent move missing from the repertoire. */
export interface CoverageGap {
    /** Normalized FEN of the opponent-to-move position. */
    fen: string;
    /** Missing SAN. */
    san: string;
    /**
     * Cumulative frequency from the start position (0–100).
     * Path probability × local share; our repertoire moves count as 100%.
     * Used for the table, X% threshold, and biggest-gap ranking.
     */
    percent: number;
    /**
     * Share of games within this position only (0–100).
     * Secondary display (tooltip / second column).
     */
    localPercent: number;
    /** Games featuring this move at this position. */
    games: number;
    /** Half-moves already played to reach this position. */
    ply: number;
    /** Ignored-gap key `${fen}|${san}`. */
    key: string;
    /** Lichess WDL counts for this move (for explorer-style results bar). */
    white: number;
    black: number;
    draws: number;
}

/** An opponent-to-move node in a repertoire tree. */
export interface OpponentNode {
    fen: string;
    ply: number;
    /** SANs already in the repertoire at this node. */
    bookSans: string[];
    /**
     * Probability of reaching this position along the repertoire path (0–1).
     * Opponent book-move explorer shares multiply; our moves contribute 1.
     * Defaults to 1 when omitted (legacy single-position callers).
     */
    pathReach?: number;
}

/** Total games for an explorer move. */
export function explorerMoveGames(move: CoverageExplorerMove): number {
    return move.white + move.black + move.draws;
}

/** Total games across explorer moves (or position totals when provided). */
export function explorerPositionGames(
    moves: CoverageExplorerMove[],
    positionTotal?: number,
): number {
    if (positionTotal !== undefined) {
        return positionTotal;
    }
    return moves.reduce((sum, move) => sum + explorerMoveGames(move), 0);
}

/**
 * Local share of `san` in an explorer move list (0–1).
 * Returns 0 when the move is missing or the position has no games.
 */
export function explorerMoveShare(
    moves: CoverageExplorerMove[],
    san: string,
    positionGames?: number,
): number {
    const total = explorerPositionGames(moves, positionGames);
    if (total <= 0) {
        return 0;
    }
    const move = moves.find((m) => m.san === san);
    if (!move) {
        return 0;
    }
    return explorerMoveGames(move) / total;
}

/**
 * Cumulative percent from start: pathReach (0–1) × local share (0–100).
 */
export function cumulativeGapPercent(pathReach: number, localPercent: number): number {
    const reach = Math.min(1, Math.max(0, pathReach));
    return reach * localPercent;
}

/**
 * Detects coverage gaps at a single opponent-to-move position.
 * A move is a gap when its **cumulative** frequency ≥ X%, sample ≥ min games
 * at this position, it is missing from the repertoire, and it is not ignored.
 *
 * `pathReach` is the probability of arriving here via the repertoire path
 * (opponent explorer shares multiply; our moves = 1). Defaults to 1.
 */
export function detectGapsAtPosition(params: {
    fen: string;
    ply: number;
    bookSans: Iterable<string>;
    explorerMoves: CoverageExplorerMove[];
    ignoredGaps?: Iterable<string>;
    xPercent?: number;
    minGames?: number;
    /** Optional position-level game total from Lichess (white+black+draws). */
    positionGames?: number;
    /** Reach probability from the start position (0–1). Defaults to 1. */
    pathReach?: number;
}): CoverageGap[] {
    const xPercent = params.xPercent ?? COVERAGE_X_PERCENT;
    const minGames = params.minGames ?? COVERAGE_MIN_GAMES;
    const pathReach = params.pathReach ?? 1;
    const book = new Set(params.bookSans);
    const ignored = new Set(params.ignoredGaps ?? []);
    const fen = normalizeOpeningFen(params.fen);
    const total = explorerPositionGames(params.explorerMoves, params.positionGames);

    if (total <= 0) {
        return [];
    }

    const gaps: CoverageGap[] = [];
    for (const move of params.explorerMoves) {
        const games = explorerMoveGames(move);
        if (games < minGames) {
            continue;
        }
        const localPercent = (100 * games) / total;
        const percent = cumulativeGapPercent(pathReach, localPercent);
        if (percent < xPercent) {
            continue;
        }
        if (book.has(move.san)) {
            continue;
        }
        const key = ignoredGapKey(fen, move.san);
        if (ignored.has(key)) {
            continue;
        }
        gaps.push({
            fen,
            san: move.san,
            percent,
            localPercent,
            games,
            ply: params.ply,
            key,
            white: move.white,
            black: move.black,
            draws: move.draws,
        });
    }

    return gaps.sort((a, b) => b.percent - a.percent || b.games - a.games);
}

/**
 * Walks the repertoire and annotates each opponent-to-move node with `pathReach`.
 * At opponent nodes, multiplies by the explorer share of each book continuation;
 * at our nodes, multiplies by 1. Same FEN via multiple paths keeps the max reach.
 */
export function annotateOpponentNodesWithPathReach(params: {
    pgn: string;
    color: OpeningColor;
    maxPly: number;
    /** Explorer moves keyed by normalized FEN. */
    explorerByFen: ReadonlyMap<string, CoverageExplorerMove[]>;
}): Array<OpponentNode & { pathReach: number }> {
    const trimmed = params.pgn.trim();
    if (!trimmed || params.maxPly <= 0) {
        return [];
    }

    const chess = new Chess({ pgn: trimmed });
    const ourSide = params.color === OpeningColor.white ? 'w' : 'b';
    const byFen = new Map<
        string,
        OpponentNode & { book: Set<string>; pathReach: number }
    >();

    const walk = (parent: Move | null, ply: number, reach: number) => {
        if (ply >= params.maxPly) {
            return;
        }

        const fen =
            parent === null
                ? normalizeOpeningFen(chess.setUpFen())
                : normalizeOpeningFen(parent.fen);
        const sideToMove = fen.split(' ')[1];
        const isOpponent = sideToMove !== ourSide;
        const siblings = siblingMoves(chess, parent);

        if (isOpponent) {
            const existing = byFen.get(fen);
            if (existing) {
                for (const move of siblings) {
                    existing.book.add(move.san);
                }
                existing.bookSans = [...existing.book];
                existing.pathReach = Math.max(existing.pathReach, reach);
            } else {
                const book = new Set(siblings.map((move) => move.san));
                byFen.set(fen, {
                    fen,
                    ply,
                    book,
                    bookSans: [...book],
                    pathReach: reach,
                });
            }
        }

        const explorerMoves = params.explorerByFen.get(fen) ?? [];
        for (const move of siblings) {
            const nextReach = isOpponent
                ? reach * explorerMoveShare(explorerMoves, move.san)
                : reach;
            walk(move, ply + 1, nextReach);
        }
    };

    walk(null, 0, 1);

    return [...byFen.values()].map(({ fen, ply, bookSans, pathReach }) => ({
        fen,
        ply,
        bookSans,
        pathReach,
    }));
}

/**
 * Walks a repertoire tree and collects unique opponent-to-move nodes up to `maxPly`.
 * For a white repertoire, opponent nodes are positions with black to move (and vice versa).
 */
export function collectOpponentNodes(params: {
    pgn: string;
    color: OpeningColor;
    maxPly: number;
}): OpponentNode[] {
    const trimmed = params.pgn.trim();
    if (!trimmed || params.maxPly <= 0) {
        return [];
    }

    const chess = new Chess({ pgn: trimmed });
    const ourSide = params.color === OpeningColor.white ? 'w' : 'b';
    const byFen = new Map<string, OpponentNode & { book: Set<string> }>();

    const walk = (parent: Move | null, ply: number) => {
        if (ply >= params.maxPly) {
            return;
        }

        const fen =
            parent === null
                ? normalizeOpeningFen(chess.setUpFen())
                : normalizeOpeningFen(parent.fen);
        const sideToMove = fen.split(' ')[1];
        const isOpponent = sideToMove !== ourSide;
        const siblings = siblingMoves(chess, parent);

        // Record opponent-to-move nodes even when the repertoire has no replies yet —
        // those empty leaves are exactly where coverage gaps appear (e.g. 1.e4 e5 2.Nf3).
        if (isOpponent) {
            const existing = byFen.get(fen);
            if (existing) {
                for (const move of siblings) {
                    existing.book.add(move.san);
                }
                existing.bookSans = [...existing.book];
            } else {
                const book = new Set(siblings.map((move) => move.san));
                byFen.set(fen, {
                    fen,
                    ply,
                    book,
                    bookSans: [...book],
                });
            }
        }

        for (const move of siblings) {
            walk(move, ply + 1);
        }
    };

    walk(null, 0);

    return [...byFen.values()].map(({ fen, ply, bookSans }) => ({ fen, ply, bookSans }));
}

/**
 * Convenience: opponent nodes for a cohort using the shared coverage max-ply table.
 */
export function collectOpponentNodesForCohort(params: {
    pgn: string;
    color: OpeningColor;
    cohort: string | undefined;
    maxPlyOverride?: number;
}): OpponentNode[] {
    const maxPly = params.maxPlyOverride ?? coverageMaxPlyForCohort(params.cohort);
    return collectOpponentNodes({
        pgn: params.pgn,
        color: params.color,
        maxPly,
    });
}

/**
 * Walks a repertoire tree and collects our-to-move nodes that have at least one book move.
 * Used to seed drill sessions when SRS cards are not yet persisted.
 */
export function collectOurNodes(params: {
    pgn: string;
    color: OpeningColor;
    maxPly: number;
}): OpponentNode[] {
    const trimmed = params.pgn.trim();
    if (!trimmed || params.maxPly <= 0) {
        return [];
    }

    const chess = new Chess({ pgn: trimmed });
    const ourSide = params.color === OpeningColor.white ? 'w' : 'b';
    const byFen = new Map<string, OpponentNode & { book: Set<string> }>();

    const walk = (parent: Move | null, ply: number) => {
        if (ply >= params.maxPly) {
            return;
        }

        const fen =
            parent === null
                ? normalizeOpeningFen(chess.setUpFen())
                : normalizeOpeningFen(parent.fen);
        const sideToMove = fen.split(' ')[1];
        const isOurs = sideToMove === ourSide;
        const siblings = siblingMoves(chess, parent);

        if (isOurs && siblings.length > 0) {
            const existing = byFen.get(fen);
            if (existing) {
                for (const move of siblings) {
                    existing.book.add(move.san);
                }
                existing.bookSans = [...existing.book];
            } else {
                const book = new Set(siblings.map((move) => move.san));
                byFen.set(fen, {
                    fen,
                    ply,
                    book,
                    bookSans: [...book],
                });
            }
        }

        for (const move of siblings) {
            walk(move, ply + 1);
        }
    };

    walk(null, 0);

    return [...byFen.values()].map(({ fen, ply, bookSans }) => ({ fen, ply, bookSans }));
}
