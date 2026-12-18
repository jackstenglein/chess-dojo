import { BotMoveProvider, BotMoveResult } from '@/components/playbot/botMoveProvider';
import { Chess } from '@jackstenglein/chess';
import {
    normalizeOpeningFen,
    siblingMoves,
} from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';

/**
 * Constrains bot replies to moves present in the repertoire tree at the current FEN.
 * Falls through to Maia/book when out of book.
 */
export function createOpeningsPracticeMoveProvider(
    repertoirePgn: string,
    random: () => number = Math.random,
): BotMoveProvider {
    const book = repertoirePgn.trim() ? new Chess({ pgn: repertoirePgn.trim() }) : null;

    return ({ fen }): BotMoveResult | null => {
        if (!book) {
            return null;
        }

        const target = normalizeOpeningFen(fen);
        // Find a node whose FEN matches by walking the tree.
        const findParent = (
            parent: ReturnType<Chess['currentMove']>,
            depth: number,
        ): ReturnType<Chess['currentMove']> | 'root' | null => {
            if (depth > 80) {
                return null;
            }
            const fenHere =
                parent === null
                    ? normalizeOpeningFen(book.setUpFen())
                    : normalizeOpeningFen(parent.fen);
            if (fenHere === target) {
                return parent === null ? 'root' : parent;
            }
            for (const child of siblingMoves(book, parent)) {
                const found = findParent(child, depth + 1);
                if (found !== null) {
                    return found;
                }
            }
            return null;
        };

        const node = findParent(null, 0);
        if (node === null) {
            return null;
        }
        const parent = node === 'root' ? null : node;
        const siblings = siblingMoves(book, parent);
        if (siblings.length === 0) {
            return null;
        }

        const pick = siblings[Math.floor(random() * siblings.length)];
        const probe = new Chess({ fen });
        const moved = probe.move(pick.san);
        if (!moved) {
            return null;
        }
        const uci = moved.uci ?? `${moved.from}${moved.to}${moved.promotion ?? ''}`;
        return { uci, san: pick.san, source: 'repertoire-spy' };
    };
}
