import { Chess } from '@jackstenglein/chess';

/**
 * The position a suggestion's thumbnail shows, from the side of the user who will play it:
 * the starting position for White, and the position after White's first move, seen from
 * Black, for the responses.
 */
export function suggestionThumbnail(suggestion: { color: 'white' | 'black'; firstMove?: string }): {
    fen: string;
    orientation: 'white' | 'black';
} {
    const chess = new Chess();
    if (suggestion.firstMove) {
        chess.move(suggestion.firstMove);
    }
    return { fen: chess.fen(), orientation: suggestion.color };
}
