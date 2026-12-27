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

function parseError(label: string) {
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
    } catch {
        throw parseError(label);
    }
    if (countTreeMoves(parsed.history()) < expected) {
        throw new OpeningPgnMergeError(`${label} contains an illegal move.`);
    }
}

export interface MergeImportedPgnsOptions {
    /** Skip games without moves (e.g. empty course modules) instead of failing. */
    skipEmpty?: boolean;
}

/**
 * Merges every game in `texts` (pasted PGN text, the contents of a .pgn file, or the PGNs of
 * a course chapter) into `basePgn`. Throws OpeningPgnMergeError with a user-facing
 * message if any game cannot be parsed, has no moves, or starts from a different position.
 * Nothing is partially applied: the result is only returned if all games merged.
 */
export function mergeImportedPgns(
    basePgn: string,
    texts: string | string[],
    { skipEmpty = false }: MergeImportedPgnsOptions = {},
): ImportedPgnResult {
    const games = (Array.isArray(texts) ? texts : [texts]).flatMap((text) => splitPgnFile(text));
    if (games.length === 0) {
        throw new OpeningPgnMergeError('Enter or upload a PGN to import.');
    }

    let merged = basePgn;
    let mergedGames = 0;
    games.forEach((game, index) => {
        const label = games.length > 1 ? `Game ${index + 1}` : 'The PGN';

        let parsed: Chess;
        try {
            parsed = new Chess({ pgn: game });
        } catch {
            throw parseError(label);
        }
        requireAllMovesLegal(game, parsed, label);
        if (parsed.history().length === 0) {
            if (skipEmpty) {
                return;
            }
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
        mergedGames++;
    });

    if (mergedGames === 0) {
        throw new OpeningPgnMergeError('There are no moves to import.');
    }

    return { pgn: merged, games: mergedGames };
}
