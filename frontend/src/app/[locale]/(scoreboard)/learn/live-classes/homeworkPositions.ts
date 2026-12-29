import { Header } from '@jackstenglein/chess';
import { split } from '@jackstenglein/pgn-parser';

/** A single position of a homework. */
export interface HomeworkPosition {
    /** The PGN of the position. */
    pgn: string;
    /** The players or the title of the position, if it has any. */
    name?: string;
    /** The side to move. */
    toMove: 'white' | 'black';
    /** The side at the bottom of the board. */
    orientation: 'white' | 'black';
}

/** Names that only number the position or say whose move it is, which the list does already. */
const PLACEHOLDER = /^(\?*|(white|black) to (move|play)|(ex|chapter)\.? *\d+)$/i;

/** Returns the value of a header, or undefined if it is missing or a placeholder. */
function realName(value: unknown): string | undefined {
    const name = typeof value === 'string' ? value.trim() : '';
    return PLACEHOLDER.test(name) ? undefined : name;
}

/**
 * Returns the positions of a homework, in order.
 * @param pgn The PGN of the homework, with one game per position.
 */
export function getHomeworkPositions(pgn: string): HomeworkPosition[] {
    return split(pgn.replace(/\r\n?/g, '\n'))
        .filter((game) => game.all.trim())
        .map((game) => {
            const tags = new Header({ pgn: game.tags }).tags as Record<string, unknown>;
            const white = realName(tags.White);
            const black = realName(tags.Black);
            const fen = typeof tags.FEN === 'string' ? tags.FEN : '';
            const toMove = fen.split(' ')[1] === 'b' ? 'black' : 'white';
            const orientation = tags.Orientation;
            return {
                pgn: game.all,
                name:
                    white && black
                        ? `${white} - ${black}`
                        : (realName(tags.ChapterName) ?? white ?? black),
                toMove,
                orientation:
                    orientation === 'white' || orientation === 'black' ? orientation : toMove,
            };
        });
}
