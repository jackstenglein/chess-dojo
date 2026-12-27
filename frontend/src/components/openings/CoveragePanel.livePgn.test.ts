import { Chess } from '@jackstenglein/chess';
import {
    scanOpponentCoverageTree,
    type CoverageExplorerMove,
} from '@jackstenglein/chess-dojo-common/src/openings/coverage';
import { OpeningColor } from '@jackstenglein/chess-dojo-common/src/openings/database';
import { normalizeOpeningFen } from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';
import { describe, expect, it, vi } from 'vitest';

describe('coverage scan of the live editor tree', () => {
    const afterNf3 = normalizeOpeningFen(
        'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 0 1',
    );

    const explorer = vi.fn((fen: string): Promise<CoverageExplorerMove[]> => {
        if (fen === afterNf3) {
            return Promise.resolve([{ san: 'Nc6', white: 60, black: 20, draws: 20 }]);
        }
        return Promise.resolve([{ san: 'e5', white: 60, black: 20, draws: 20 }]);
    });

    it('includes a move that exists only in the editor, not in the persisted pgn', async () => {
        const persisted = '1. e4 e5 *';
        const chess = new Chess({ pgn: persisted });
        chess.move('Nf3', { previousMove: chess.lastMove() });
        const live = chess.renderPgn();
        expect(live).not.toBe(persisted);

        const scan = (pgn: string) =>
            scanOpponentCoverageTree({
                pgn,
                color: OpeningColor.white,
                fetchExplorerMoves: explorer,
                xPercent: 1,
                minGames: 1,
            });

        const persistedNodes = await scan(persisted);
        const liveNodes = await scan(live);

        expect(persistedNodes.map((n) => n.fen)).not.toContain(afterNf3);
        expect(liveNodes.map((n) => n.fen)).toContain(afterNf3);
        expect(explorer).toHaveBeenCalledWith(afterNf3);
    });
});
