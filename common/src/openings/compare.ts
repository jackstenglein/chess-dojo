import { Chess, Move } from '@jackstenglein/chess';
import { OpeningColor } from './database';
import { normalizeOpeningFen, siblingMoves } from './pgnStats';

/** Result when a game mainline leaves a repertoire. */
export interface FirstDeviation {
    /** 1-based ply of the first out-of-book move. */
    ply: number;
    /** SAN of the out-of-book move. */
    san: string;
    /** Normalized FEN before the out-of-book move. */
    fenBefore: string;
    /** Book SANs that were available at that node (may be empty). */
    bookSans: string[];
    /** Optional repertoire identity when comparing a known repertoire. */
    repertoireOwner?: string;
    repertoireId?: string;
}

/** Minimal repertoire fields needed for multi-tree compare. */
export interface CompareRepertoire {
    owner: string;
    id: string;
    color: OpeningColor;
    active?: boolean;
    pgn: string;
    /**
     * Optional pre-parsed tree. When set, `findFirstDeviationAcross` reuses it
     * instead of parsing `pgn` again (session cache for game-viewer leave-book).
     */
    chess?: Chess;
}

/**
 * Walks `gameSans` against one repertoire tree.
 * At each node, the game SAN is in book if it matches **any** sibling continuation.
 * Returns the first deviation, or `null` if the game stays in book through all SANs.
 */
export function findFirstDeviation(
    repertoirePgn: string,
    gameSans: string[],
    meta?: Pick<FirstDeviation, 'repertoireOwner' | 'repertoireId'>,
): FirstDeviation | null {
    const trimmed = repertoirePgn.trim();
    if (!trimmed) {
        if (gameSans.length === 0) {
            return null;
        }
        const chess = new Chess();
        return {
            ply: 1,
            san: gameSans[0],
            fenBefore: normalizeOpeningFen(chess.fen()),
            bookSans: [],
            ...meta,
        };
    }

    const book = new Chess({ pgn: trimmed });
    let parent: Move | null = null;

    for (let i = 0; i < gameSans.length; i++) {
        const san = gameSans[i];
        const siblings = siblingMoves(book, parent);
        const fenBefore =
            parent === null
                ? normalizeOpeningFen(book.setUpFen())
                : normalizeOpeningFen(parent.fen);
        const match = siblings.find((move) => move.san === san);
        if (!match) {
            return {
                ply: i + 1,
                san,
                fenBefore,
                bookSans: siblings.map((move) => move.san),
                ...meta,
            };
        }
        parent = match;
    }

    return null;
}

/**
 * Compares a game mainline to multiple active repertoires for the played color.
 *
 * A ply stays in book while **any** still-matching repertoire accepts the SAN
 * (including multi-sibling any-match within that repertoire). Deviation is the
 * first ply where no remaining repertoire accepts the move.
 *
 * Inactive repertoires are skipped unless `includeInactive` is true.
 */
export function findFirstDeviationAcross(
    repertoires: CompareRepertoire[],
    gameSans: string[],
    color: OpeningColor,
    options?: { includeInactive?: boolean },
): FirstDeviation | null {
    interface Cursor {
        repertoire: CompareRepertoire;
        chess: Chess;
        parent: Move | null;
    }

    let cursors: Cursor[] = repertoires
        .filter((rep) => rep.color === color)
        .filter((rep) => options?.includeInactive || rep.active !== false)
        .filter((rep) => rep.chess != null || rep.pgn.trim().length > 0)
        .map((repertoire) => ({
            repertoire,
            chess:
                repertoire.chess ??
                (repertoire.pgn.trim() ? new Chess({ pgn: repertoire.pgn }) : new Chess()),
            parent: null as Move | null,
        }));

    if (cursors.length === 0) {
        if (gameSans.length === 0) {
            return null;
        }
        return {
            ply: 1,
            san: gameSans[0],
            fenBefore: normalizeOpeningFen(new Chess().fen()),
            bookSans: [],
        };
    }

    for (let i = 0; i < gameSans.length; i++) {
        const san = gameSans[i];
        const next: Cursor[] = [];
        const bookSans = new Set<string>();
        let fenBefore = '';

        for (const cursor of cursors) {
            const siblings = siblingMoves(cursor.chess, cursor.parent);
            fenBefore =
                cursor.parent === null
                    ? normalizeOpeningFen(cursor.chess.setUpFen())
                    : normalizeOpeningFen(cursor.parent.fen);
            for (const move of siblings) {
                bookSans.add(move.san);
            }
            const match = siblings.find((move) => move.san === san);
            if (match) {
                next.push({ ...cursor, parent: match });
            }
        }

        if (next.length === 0) {
            // Prefer meta from the last repertoire that was still in book.
            const last = cursors[0]?.repertoire;
            return {
                ply: i + 1,
                san,
                fenBefore:
                    fenBefore ||
                    normalizeOpeningFen(
                        cursors[0]?.parent
                            ? cursors[0].parent.fen
                            : (cursors[0]?.chess.setUpFen() ?? new Chess().fen()),
                    ),
                bookSans: [...bookSans],
                repertoireOwner: last?.owner,
                repertoireId: last?.id,
            };
        }

        cursors = next;
    }

    return null;
}
