import { Chess, Move } from '@jackstenglein/chess';
import { COVERAGE_MIN_GAMES, COVERAGE_X_PERCENT } from './config';
import { ignoredGapKey, OpeningColor } from './database';
import { normalizeOpeningFen, siblingMoves } from './pgnStats';

/** True when an optional ply cap is set and this ply is at/past it. */
function pastMaxPly(ply: number, maxPly: number | undefined): boolean {
    return maxPly !== undefined && ply >= maxPly;
}

/** True when an optional ply cap is explicitly disabled (≤0). */
function maxPlyDisabled(maxPly: number | undefined): boolean {
    return maxPly !== undefined && maxPly <= 0;
}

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
        });
    }

    return gaps.sort((a, b) => b.percent - a.percent || b.games - a.games);
}

/**
 * Walks a repertoire tree and collects unique opponent-to-move nodes.
 * For a white repertoire, opponent nodes are positions with black to move (and vice versa).
 * Omit `maxPly` to walk the entire book; pass it only for tests.
 */
export function collectOpponentNodes(params: {
    pgn: string;
    color: OpeningColor;
    /** Optional depth limit. Omit for unlimited (full repertoire tree). */
    maxPly?: number;
}): OpponentNode[] {
    const trimmed = params.pgn.trim();
    if (!trimmed || maxPlyDisabled(params.maxPly)) {
        return [];
    }

    const chess = new Chess({ pgn: trimmed });
    const ourSide = params.color === OpeningColor.white ? 'w' : 'b';
    const byFen = new Map<string, OpponentNode & { book: Set<string> }>();

    const walk = (parent: Move | null, ply: number) => {
        if (pastMaxPly(ply, params.maxPly)) {
            return;
        }

        const siblings = siblingMoves(chess, parent);
        if (siblings.length === 0) {
            return;
        }

        const fen =
            parent === null
                ? normalizeOpeningFen(chess.setUpFen())
                : normalizeOpeningFen(parent.fen);
        const sideToMove = fen.split(' ')[1];
        const isOpponent = sideToMove !== ourSide;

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
 * Opponent nodes for coverage. Walks the full repertoire (no cohort ply cap).
 * `cohort` is unused (ratings stay cohort-based at the explorer fetch layer).
 * Pass `maxPlyOverride` only for tests.
 */
export function collectOpponentNodesForCohort(params: {
    pgn: string;
    color: OpeningColor;
    cohort?: string | undefined;
    maxPlyOverride?: number;
}): OpponentNode[] {
    return collectOpponentNodes({
        pgn: params.pgn,
        color: params.color,
        maxPly: params.maxPlyOverride,
    });
}
