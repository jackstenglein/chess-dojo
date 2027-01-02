import { Chess, Move } from '@jackstenglein/chess';
import { COVERAGE_MIN_GAMES, COVERAGE_X_PERCENT } from './config';
import { ignoredGapKey, OpeningColor } from './database';
import { normalizeOpeningFen, parseOpeningTree, siblingMoves } from './pgnStats';

/** A parsed tree, or a PGN that still needs parsing. */
export interface OpeningTreeSource {
    pgn?: string;
    chess?: Chess;
}

/**
 * Returns the caller's parsed tree, or parses `pgn` once for this call.
 * Empty when neither source has moves.
 */
function resolveOpeningTree(source: OpeningTreeSource): Chess | null {
    if (source.chess) {
        return source.chess;
    }
    const trimmed = source.pgn?.trim();
    if (!trimmed) {
        return null;
    }
    return parseOpeningTree(trimmed);
}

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

/** Whether a qualifying opponent move is already in the repertoire. */
export type CoverageMoveKind = 'gap' | 'covered';

/**
 * Table row for the current position: a gap or a covered opponent move,
 * with Chessbook-style subtree completion (0–1).
 */
export interface CoverageMoveRow extends CoverageGap {
    kind: CoverageMoveKind;
    /**
     * Subtree coverage ratio (0–1): covered weight / target weight among
     * qualifying opponent moves deeper in this move's line.
     * Gaps are 0; covered with an empty target is 1.
     */
    completion: number;
}

/** Weights used to compute subtree completion. */
export interface SubtreeCompletion {
    /** Sum of cumulative % for qualifying deeper opponent moves that are in book. */
    coveredWeight: number;
    /** Sum of cumulative % for all qualifying deeper opponent moves (dismissed excluded). */
    targetWeight: number;
    /** coveredWeight / targetWeight, or 1 when targetWeight is 0. */
    completion: number;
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
 * Qualifying opponent moves at a position (threshold + min games), both book and missing.
 * Dismissed keys are omitted. Sorted by cumulative % descending.
 */
export function listQualifyingOpponentMoves(params: {
    fen: string;
    ply: number;
    bookSans: Iterable<string>;
    explorerMoves: CoverageExplorerMove[];
    ignoredGaps?: Iterable<string>;
    xPercent?: number;
    minGames?: number;
    positionGames?: number;
    pathReach?: number;
}): (CoverageGap & { kind: CoverageMoveKind })[] {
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

    const rows: (CoverageGap & { kind: CoverageMoveKind })[] = [];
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
        const key = ignoredGapKey(fen, move.san);
        if (ignored.has(key)) {
            continue;
        }
        const inBook = book.has(move.san);
        rows.push({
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
            kind: inBook ? 'covered' : 'gap',
        });
    }

    return rows.sort((a, b) => b.percent - a.percent || b.games - a.games);
}

/**
 * Locates the repertoire move that was played from `fen` with SAN `san`.
 */
function findMoveFromFen(chess: Chess, fen: string, san: string): Move | null {
    const target = normalizeOpeningFen(fen);
    const search = (parent: Move | null): Move | null => {
        const here =
            parent === null
                ? normalizeOpeningFen(chess.setUpFen())
                : normalizeOpeningFen(parent.fen);
        const siblings = siblingMoves(chess, parent);
        if (here === target) {
            return siblings.find((move) => move.san === san) ?? null;
        }
        for (const move of siblings) {
            const hit = search(move);
            if (hit) {
                return hit;
            }
        }
        return null;
    };
    return search(null);
}

/**
 * Subtree coverage after playing covered opponent move `san` at `fen`.
 *
 * Target = every qualifying opponent move (≥ X% cumulative, ≥ min games, not
 * dismissed) in the repertoire subtree under that move (descendants only).
 * Covered = the subset already in the repertoire. Weights are cumulative %.
 * Empty target → completion 1 (nothing below needs covering).
 */
export function subtreeCompletion(params: {
    pgn?: string;
    chess?: Chess;
    color: OpeningColor;
    fen: string;
    san: string;
    /** Ply of the opponent-to-move position where `san` is played. */
    ply: number;
    /**
     * Optional depth limit for tests. Omit for unlimited (production):
     * walks stop only via qualifying thresholds on the caller side.
     */
    maxPly?: number;
    explorerByFen: ReadonlyMap<string, CoverageExplorerMove[]>;
    positionGamesByFen?: ReadonlyMap<string, number>;
    pathReachByFen: ReadonlyMap<string, number>;
    bookSansByFen: ReadonlyMap<string, readonly string[]>;
    ignoredGaps?: Iterable<string>;
    xPercent?: number;
    minGames?: number;
}): SubtreeCompletion {
    const chess = resolveOpeningTree(params);
    if (!chess || maxPlyDisabled(params.maxPly)) {
        return { coveredWeight: 0, targetWeight: 0, completion: 1 };
    }

    const root = findMoveFromFen(chess, params.fen, params.san);
    if (!root) {
        return { coveredWeight: 0, targetWeight: 0, completion: 1 };
    }

    const ourSide = params.color === OpeningColor.white ? 'w' : 'b';
    const xPercent = params.xPercent ?? COVERAGE_X_PERCENT;
    const minGames = params.minGames ?? COVERAGE_MIN_GAMES;
    const ignored = new Set(params.ignoredGaps ?? []);
    let coveredWeight = 0;
    let targetWeight = 0;

    const walk = (parent: Move, ply: number) => {
        if (pastMaxPly(ply, params.maxPly)) {
            return;
        }

        const fen = normalizeOpeningFen(parent.fen);
        const sideToMove = fen.split(' ')[1];
        const isOpponent = sideToMove !== ourSide;
        const children = siblingMoves(chess, parent);

        if (isOpponent) {
            const explorerMoves = params.explorerByFen.get(fen) ?? [];
            const positionGames = params.positionGamesByFen?.get(fen);
            const pathReach = params.pathReachByFen.get(fen) ?? 0;
            const bookSans = params.bookSansByFen.get(fen) ?? [];
            const qualifying = listQualifyingOpponentMoves({
                fen,
                ply,
                bookSans,
                explorerMoves,
                ignoredGaps: ignored,
                xPercent,
                minGames,
                positionGames,
                pathReach,
            });
            for (const row of qualifying) {
                targetWeight += row.percent;
                if (row.kind === 'covered') {
                    coveredWeight += row.percent;
                }
            }
        }

        for (const child of children) {
            walk(child, ply + 1);
        }
    };

    // Start from the position *after* the covered opponent move (our turn).
    walk(root, params.ply + 1);

    if (targetWeight <= 0) {
        return { coveredWeight: 0, targetWeight: 0, completion: 1 };
    }
    return {
        coveredWeight,
        targetWeight,
        completion: coveredWeight / targetWeight,
    };
}

/**
 * Overall repertoire coverage: sum of qualifying opponent moves across the tree
 * (same weights as per-move completion bars). Empty target → 100%.
 */
export function computeRepertoireCoverageCompletion(params: {
    nodes: {
        fen: string;
        ply: number;
        bookSans: Iterable<string>;
        pathReach: number;
    }[];
    explorerByFen: ReadonlyMap<string, CoverageExplorerMove[]>;
    positionGamesByFen?: ReadonlyMap<string, number>;
    ignoredGaps?: Iterable<string>;
    xPercent?: number;
    minGames?: number;
}): SubtreeCompletion {
    let coveredWeight = 0;
    let targetWeight = 0;

    for (const node of params.nodes) {
        const qualifying = listQualifyingOpponentMoves({
            fen: node.fen,
            ply: node.ply,
            bookSans: node.bookSans,
            explorerMoves: params.explorerByFen.get(node.fen) ?? [],
            ignoredGaps: params.ignoredGaps,
            xPercent: params.xPercent,
            minGames: params.minGames,
            positionGames: params.positionGamesByFen?.get(node.fen),
            pathReach: node.pathReach,
        });
        for (const row of qualifying) {
            targetWeight += row.percent;
            if (row.kind === 'covered') {
                coveredWeight += row.percent;
            }
        }
    }

    if (targetWeight <= 0) {
        return { coveredWeight: 0, targetWeight: 0, completion: 1 };
    }
    return {
        coveredWeight,
        targetWeight,
        completion: coveredWeight / targetWeight,
    };
}

/**
 * Gaps + covered qualifying moves at one position, with subtree completion on covered rows.
 */
export function listCoverageMovesAtPosition(params: {
    fen: string;
    ply: number;
    bookSans: Iterable<string>;
    explorerMoves: CoverageExplorerMove[];
    ignoredGaps?: Iterable<string>;
    xPercent?: number;
    minGames?: number;
    positionGames?: number;
    pathReach?: number;
    /** Tree context for covered-row completion bars. */
    subtree?: {
        pgn?: string;
        chess?: Chess;
        color: OpeningColor;
        /** Optional; omit for unlimited depth. */
        maxPly?: number;
        explorerByFen: ReadonlyMap<string, CoverageExplorerMove[]>;
        positionGamesByFen?: ReadonlyMap<string, number>;
        pathReachByFen: ReadonlyMap<string, number>;
        bookSansByFen: ReadonlyMap<string, readonly string[]>;
    };
}): CoverageMoveRow[] {
    const rows = listQualifyingOpponentMoves(params);
    return rows.map((row) => {
        if (row.kind === 'gap') {
            return { ...row, completion: 0 };
        }
        if (!params.subtree) {
            return { ...row, completion: 1 };
        }
        const sub = subtreeCompletion({
            ...params.subtree,
            fen: params.fen,
            san: row.san,
            ply: params.ply,
            ignoredGaps: params.ignoredGaps,
            xPercent: params.xPercent,
            minGames: params.minGames,
        });
        return { ...row, completion: sub.completion };
    });
}

/**
 * Walks the repertoire and annotates each opponent-to-move node with `pathReach`.
 * At opponent nodes, multiplies by the explorer share of each book continuation;
 * at our nodes, multiplies by 1. Same FEN via multiple paths keeps the max reach.
 * Omit `maxPly` for an unlimited walk of the repertoire book.
 */
export function annotateOpponentNodesWithPathReach(params: {
    pgn: string;
    color: OpeningColor;
    /** Optional depth limit for tests. Omit for unlimited. */
    maxPly?: number;
    /** Explorer moves keyed by normalized FEN. */
    explorerByFen: ReadonlyMap<string, CoverageExplorerMove[]>;
}): (OpponentNode & { pathReach: number })[] {
    const trimmed = params.pgn.trim();
    if (!trimmed || maxPlyDisabled(params.maxPly)) {
        return [];
    }

    const chess = new Chess({ pgn: trimmed });
    const ourSide = params.color === OpeningColor.white ? 'w' : 'b';
    const byFen = new Map<string, OpponentNode & { book: Set<string>; pathReach: number }>();

    const walk = (parent: Move | null, ply: number, reach: number) => {
        if (pastMaxPly(ply, params.maxPly)) {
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
 * Walks a repertoire tree and collects unique opponent-to-move nodes.
 * For a white repertoire, opponent nodes are positions with black to move (and vice versa).
 * Omit `maxPly` to walk the entire book; pass it only for tests or drill helpers.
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

/** One scanned opponent node with explorer data and cumulative path reach. */
export type ScannedOpponentNode = OpponentNode & {
    explorerMoves: CoverageExplorerMove[];
    positionGames: number;
    pathReach: number;
};

/**
 * Walks the repertoire book, fetching explorer data for opponent nodes.
 * Stops descending a branch when cumulative path reach falls below `xPercent`
 * or when the position sample is below `minGames` (nothing deeper can qualify).
 * Sibling branches are walked concurrently; callers should supply a cached,
 * concurrency-limited `fetchExplorerMoves`.
 */
export function scanOpponentCoverageTree(params: {
    pgn?: string;
    chess?: Chess;
    color: OpeningColor;
    fetchExplorerMoves: (fen: string) => Promise<CoverageExplorerMove[]>;
    xPercent?: number;
    minGames?: number;
    /** Optional depth limit for tests. Omit for unlimited. */
    maxPly?: number;
    shouldCancel?: () => boolean;
}): Promise<ScannedOpponentNode[]> {
    const chess = resolveOpeningTree(params);
    if (!chess || maxPlyDisabled(params.maxPly)) {
        return Promise.resolve([]);
    }

    const xPercent = params.xPercent ?? COVERAGE_X_PERCENT;
    const minGames = params.minGames ?? COVERAGE_MIN_GAMES;
    const ourSide = params.color === OpeningColor.white ? 'w' : 'b';
    const byFen = new Map<string, ScannedOpponentNode & { book: Set<string> }>();

    const walk = async (parent: Move | null, ply: number, reach: number): Promise<void> => {
        if (params.shouldCancel?.() || pastMaxPly(ply, params.maxPly)) {
            return;
        }

        const fen =
            parent === null
                ? normalizeOpeningFen(chess.setUpFen())
                : normalizeOpeningFen(parent.fen);
        const sideToMove = fen.split(' ')[1];
        const isOpponent = sideToMove !== ourSide;
        const siblings = siblingMoves(chess, parent);

        if (!isOpponent) {
            await Promise.all(siblings.map((move) => walk(move, ply + 1, reach)));
            return;
        }

        // Cumulative % cannot recover deeper in this branch.
        if (reach * 100 < xPercent) {
            return;
        }

        const mergeBook = (node: ScannedOpponentNode & { book: Set<string> }) => {
            for (const move of siblings) {
                node.book.add(move.san);
            }
            node.bookSans = [...node.book];
        };

        let existing = byFen.get(fen);
        if (existing && reach <= existing.pathReach) {
            // Already explored this position with equal/better reach — still merge books.
            mergeBook(existing);
            return;
        }

        const explorerMoves = existing?.explorerMoves ?? (await params.fetchExplorerMoves(fen));
        if (params.shouldCancel?.()) {
            return;
        }
        const positionGames =
            existing?.positionGames ??
            explorerMoves.reduce((sum, m) => sum + m.white + m.black + m.draws, 0);

        existing = byFen.get(fen);
        if (existing && reach <= existing.pathReach) {
            mergeBook(existing);
            return;
        }

        if (existing) {
            mergeBook(existing);
            existing.pathReach = Math.max(existing.pathReach, reach);
        } else {
            const book = new Set(siblings.map((move) => move.san));
            byFen.set(fen, {
                fen,
                ply,
                book,
                bookSans: [...book],
                explorerMoves,
                positionGames,
                pathReach: reach,
            });
        }

        // Sample only shrinks along a line — nothing deeper can meet minGames.
        if (positionGames < minGames) {
            return;
        }

        await Promise.all(
            siblings.map(async (move) => {
                const nextReach = reach * explorerMoveShare(explorerMoves, move.san, positionGames);
                if (nextReach * 100 < xPercent) {
                    return;
                }
                await walk(move, ply + 1, nextReach);
            }),
        );
    };

    return walk(null, 0, 1).then(() =>
        [...byFen.values()].map(
            ({ fen, ply, bookSans, explorerMoves, positionGames, pathReach }) => ({
                fen,
                ply,
                bookSans,
                explorerMoves,
                positionGames,
                pathReach,
            }),
        ),
    );
}

/**
 * Walks a repertoire tree and collects our-to-move nodes that have at least one book move.
 * Used to seed drill sessions when SRS cards are not yet persisted.
 */
export function collectOurNodes(params: {
    pgn?: string;
    chess?: Chess;
    color: OpeningColor;
    maxPly: number;
}): OpponentNode[] {
    const chess = resolveOpeningTree(params);
    if (!chess || params.maxPly <= 0) {
        return [];
    }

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
