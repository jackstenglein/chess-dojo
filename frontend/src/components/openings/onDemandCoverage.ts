import {
    explorerMoveShare,
    explorerPositionGames,
    type CoverageExplorerMove,
} from '@jackstenglein/chess-dojo-common/src/openings/coverage';
import { normalizeOpeningFen } from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';

/** Explorer data for one position. */
export interface PositionExplorerData {
    explorerMoves: CoverageExplorerMove[];
    positionGames: number;
}

/** A position outside the repertoire scan, fetched when the user steps onto it. */
export interface OnDemandPosition extends PositionExplorerData {
    /** Normalized FEN of the position. */
    fen: string;
    /** Probability of arriving here along the current line (opponent shares multiply). */
    pathReach: number;
}

/**
 * Loads the explorer data of a position that the (bounded) repertoire scan did not reach,
 * plus the path reach needed for the cumulative percentages.
 *
 * `line` is every move from the start position to the position, with the FEN before each.
 * The reach multiplies the explorer share of each move the opponent played. Positions the
 * scan already has are reused, and the rest go through `fetchExplorerMoves` one at a time
 * (that is the cached, retrying fetcher), so stepping onto a deep position costs a few
 * requests at most, once.
 */
export async function loadOnDemandPosition(params: {
    fen: string;
    line: { fenBefore: string; san: string }[];
    ourSide: 'w' | 'b';
    scanned: ReadonlyMap<string, PositionExplorerData>;
    fetchExplorerMoves: (fen: string) => Promise<CoverageExplorerMove[]>;
    shouldCancel?: () => boolean;
}): Promise<OnDemandPosition | null> {
    const dataAt = async (fen: string): Promise<PositionExplorerData> => {
        const known = params.scanned.get(normalizeOpeningFen(fen));
        if (known) {
            return known;
        }
        const explorerMoves = await params.fetchExplorerMoves(fen);
        return { explorerMoves, positionGames: explorerPositionGames(explorerMoves) };
    };

    let pathReach = 1;
    for (const { fenBefore, san } of params.line) {
        if (fenBefore.split(' ')[1] === params.ourSide) {
            continue;
        }
        const data = await dataAt(fenBefore);
        if (params.shouldCancel?.()) {
            return null;
        }
        pathReach *= explorerMoveShare(data.explorerMoves, san, data.positionGames);
    }

    const here = await dataAt(params.fen);
    if (params.shouldCancel?.()) {
        return null;
    }
    return { fen: normalizeOpeningFen(params.fen), pathReach, ...here };
}
