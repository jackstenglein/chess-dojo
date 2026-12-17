import {
    COVERAGE_MIN_GAMES,
    COVERAGE_X_PERCENT,
} from '@jackstenglein/chess-dojo-common/src/openings/config';
import {
    cumulativeGapPercent,
    explorerMoveGames,
    explorerPositionGames,
    type CoverageExplorerMove,
    type CoverageMoveRow,
} from '@jackstenglein/chess-dojo-common/src/openings/coverage';
import { ignoredGapKey } from '@jackstenglein/chess-dojo-common/src/openings/database';
import { normalizeOpeningFen } from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';

export interface MutedCoverageRows {
    /** Below the cumulative-% or min-games filters, not dismissed. Never counted as gaps. */
    belowThreshold: CoverageMoveRow[];
    /** Dismissed by the user, whether or not they still pass the filters. */
    dismissed: CoverageMoveRow[];
}

/**
 * Explorer moves at an opponent position that are NOT in the active coverage
 * table: moves under the X% / min-games filters, and every dismissed move.
 * Each list is sorted by cumulative % descending. These rows are display-only;
 * gap detection and completion still use the filtered set.
 */
export function listMutedCoverageRows(params: {
    fen: string;
    ply: number;
    bookSans: Iterable<string>;
    explorerMoves: CoverageExplorerMove[];
    dismissedKeys: Iterable<string>;
    xPercent?: number;
    minGames?: number;
    positionGames?: number;
    pathReach?: number;
}): MutedCoverageRows {
    const xPercent = params.xPercent ?? COVERAGE_X_PERCENT;
    const minGames = params.minGames ?? COVERAGE_MIN_GAMES;
    const pathReach = params.pathReach ?? 1;
    const book = new Set(params.bookSans);
    const dismissedKeys = new Set(params.dismissedKeys);
    const fen = normalizeOpeningFen(params.fen);
    const total = explorerPositionGames(params.explorerMoves, params.positionGames);

    const result: MutedCoverageRows = { belowThreshold: [], dismissed: [] };
    if (total <= 0) {
        return result;
    }

    for (const move of params.explorerMoves) {
        const games = explorerMoveGames(move);
        if (games <= 0) {
            continue;
        }
        const localPercent = (100 * games) / total;
        const percent = cumulativeGapPercent(pathReach, localPercent);
        const key = ignoredGapKey(fen, move.san);
        const row: CoverageMoveRow = {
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
            kind: book.has(move.san) ? 'covered' : 'gap',
            completion: 0,
        };

        if (dismissedKeys.has(key)) {
            result.dismissed.push(row);
        } else if (percent < xPercent || games < minGames) {
            result.belowThreshold.push(row);
        }
    }

    const byPercent = (a: CoverageMoveRow, b: CoverageMoveRow) =>
        b.percent - a.percent || b.games - a.games;
    result.belowThreshold.sort(byPercent);
    result.dismissed.sort(byPercent);
    return result;
}

/**
 * What to tell the user when an opponent-to-move position has no rows to show. The cause
 * differs, and "no qualifying moves" is only true for the last two.
 */
export function coverageEmptyMessage(params: {
    /** The scan of the repertoire failed (explorer unavailable or rate limited). */
    scanFailed: boolean;
    /** Games the explorer has at this position, or undefined if the scan did not reach it. */
    positionGames: number | undefined;
    xPercent: number;
}): string {
    if (params.scanFailed) {
        return 'Could not load Lichess data for this repertoire. The explorer may be busy or rate limited.';
    }
    if (params.positionGames === undefined) {
        return `This position is not scanned: it is reached in under ${params.xPercent}% of games along this line, or the line was just edited.`;
    }
    if (params.positionGames <= 0) {
        return 'The Lichess explorer has no games for this position at your rating level.';
    }
    return 'No qualifying opponent moves here.';
}
