import { Chess, Move } from '@jackstenglein/chess';
import {
    mergeOpeningPgns,
    OpeningPgnMergeError,
} from '@jackstenglein/chess-dojo-common/src/openings/mergePgn';
import { splitPgnFile } from '@jackstenglein/chess-dojo-common/src/puzzlebase/splitPgnFile';
import { parse, type ParseTree } from '@jackstenglein/pgn-parser';

export interface ImportedPgnResult {
    /** The repertoire PGN with every imported game merged in. */
    pgn: string;
    /** How many games were merged. */
    games: number;
}

type ParsedMove = ParseTree['moves'][number];

function countParsedMoves(moves: ParsedMove[]): number {
    return moves.reduce(
        (total, move) =>
            total + 1 + move.variations.reduce((sum, line) => sum + countParsedMoves(line), 0),
        0,
    );
}

function countTreeMoves(moves: Move[]): number {
    return moves.reduce(
        (total, move) =>
            total +
            1 +
            (move.variations ?? []).reduce((sum, line) => sum + countTreeMoves(line), 0),
        0,
    );
}

function parseError(label: string, cause: unknown) {
    console.error('Failed to parse imported PGN', cause);
    return new OpeningPgnMergeError(
        `${label} could not be parsed. Check that it is valid PGN text.`,
    );
}

/**
 * Chess silently drops a line from the first illegal move onward instead of throwing, so
 * compare against the raw parse to refuse partially understood games.
 */
function requireAllMovesLegal(game: string, parsed: Chess, label: string) {
    let expected: number;
    try {
        expected = countParsedMoves(parse(game, { startRule: 'game' }).moves);
    } catch (cause) {
        throw parseError(label, cause);
    }
    if (countTreeMoves(parsed.history()) < expected) {
        throw new OpeningPgnMergeError(`${label} contains an illegal move.`);
    }
}

/**
 * Merges every game in `text` (a pasted PGN or the contents of a .pgn file) into `basePgn`
 * using the same merge as the course import. Throws OpeningPgnMergeError with a user-facing
 * message if any game cannot be parsed, has no moves, or starts from a different position.
 * Nothing is partially applied: the result is only returned if all games merged.
 */
export function mergeImportedPgns(basePgn: string, text: string): ImportedPgnResult {
    const games = splitPgnFile(text);
    if (games.length === 0) {
        throw new OpeningPgnMergeError('Enter or upload a PGN to import.');
    }

    let merged = basePgn;
    games.forEach((game, index) => {
        const label = games.length > 1 ? `Game ${index + 1}` : 'The PGN';

        let parsed: Chess;
        try {
            parsed = new Chess({ pgn: game });
        } catch (cause) {
            throw parseError(label, cause);
        }
        requireAllMovesLegal(game, parsed, label);
        if (parsed.history().length === 0) {
            throw new OpeningPgnMergeError(`${label} has no moves.`);
        }

        try {
            merged = mergeOpeningPgns(merged, game);
        } catch (cause) {
            if (cause instanceof OpeningPgnMergeError) {
                throw new OpeningPgnMergeError(
                    games.length > 1 ? `${label}: ${cause.message}` : cause.message,
                );
            }
            throw cause;
        }
    });

    return { pgn: merged, games: games.length };
}
