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
    /** Frequency of this move in the explorer sample (0–100). */
    percent: number;
    /** Games featuring this move. */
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
 * Detects coverage gaps at a single opponent-to-move position.
 * A move is a gap when its frequency ≥ X%, sample ≥ min games, it is missing
 * from the repertoire, and it is not in `ignoredGaps`.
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
}): CoverageGap[] {
    const xPercent = params.xPercent ?? COVERAGE_X_PERCENT;
    const minGames = params.minGames ?? COVERAGE_MIN_GAMES;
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
        const percent = (100 * games) / total;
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
