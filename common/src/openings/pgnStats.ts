import { Chess, Move, normalizeFen } from '@jackstenglein/chess';

/**
 * Counts every move in a line, including all nested variations.
 * Mirrors the puzzlebase parse helper so repertoire move budgets stay consistent.
 */
export function countMovesInLine(line: Move[]): number {
    let count = 0;
    for (const move of line) {
        count += 1;
        for (const variation of move.variations) {
            count += countMovesInLine(variation);
        }
    }
    return count;
}

/**
 * Counts all moves across every branch of a PGN tree.
 * Empty / missing PGN returns 0. Invalid PGN throws from the Chess constructor.
 */
export function countMovesInPgn(pgn: string | undefined | null): number {
    const trimmed = pgn?.trim();
    if (!trimmed) {
        return 0;
    }
    const chess = new Chess({ pgn: trimmed });
    return countMovesInLine(chess.history());
}

/**
 * Normalizes a FEN the same way explorer / SRS keys do
 * (drop halfmove/fullmove clocks; legalize en passant).
 */
export function normalizeOpeningFen(fen: string): string {
    return normalizeFen(fen);
}

/**
 * Returns the sibling continuations from `parent` in a repertoire tree:
 * the mainline next move plus the first move of each variation.
 *
 * Multi-alternative nodes expose every allowed SAN here — any match is in book.
 */
export function siblingMoves(chess: Chess, parent: Move | null): Move[] {
    const main = parent === null ? chess.firstMove() : parent.next;
    if (!main) {
        return [];
    }
    const alts = main.variations
        .map((variation) => variation[0])
        .filter((move): move is Move => move !== undefined);
    return [main, ...alts];
}

/**
 * SANs of every sibling continuation from `parent`.
 */
export function siblingSans(chess: Chess, parent: Move | null): string[] {
    return siblingMoves(chess, parent).map((move) => move.san);
}

/**
 * Parses a repertoire PGN into a reusable tree. Empty PGN yields a start-position board.
 */
export function parseOpeningTree(pgn: string | undefined | null): Chess {
    const trimmed = pgn?.trim();
    return trimmed ? new Chess({ pgn: trimmed }) : new Chess();
}

/**
 * Returns the repertoire SANs available at `fen` on an already-parsed tree.
 * Empty when the FEN is not reached in the tree or has no continuations.
 */
export function bookSansOnTree(chess: Chess, fen: string): string[] {
    const target = normalizeOpeningFen(fen);
    let found: string[] | undefined;

    const walk = (parent: Move | null) => {
        if (found) {
            return;
        }
        const nodeFen =
            parent === null
                ? normalizeOpeningFen(chess.setUpFen())
                : normalizeOpeningFen(parent.fen);
        const siblings = siblingMoves(chess, parent);
        if (nodeFen === target) {
            found = siblings.map((move) => move.san);
            return;
        }
        for (const move of siblings) {
            walk(move);
        }
    };

    walk(null);
    return found ?? [];
}

/**
 * Returns the repertoire SANs available at `fen` (any sibling match is in book).
 * Empty when the FEN is not reached in the tree or has no continuations.
 */
export function bookSansAtFen(pgn: string, fen: string): string[] {
    const trimmed = pgn.trim();
    if (!trimmed) {
        return [];
    }
    return bookSansOnTree(parseOpeningTree(trimmed), fen);
}
