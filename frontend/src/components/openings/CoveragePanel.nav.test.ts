import { Chess } from '@jackstenglein/chess';
import { collectOpponentNodes } from '@jackstenglein/chess-dojo-common/src/openings/coverage';
import {
    pickBiggestGapPosition,
    pickFirstGapPosition,
    pickNextGapInLine,
} from '@jackstenglein/chess-dojo-common/src/openings/coverageNavigate';
import { OpeningColor } from '@jackstenglein/chess-dojo-common/src/openings/database';
import { normalizeOpeningFen } from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';
import { describe, expect, it } from 'vitest';
import { mainlineOpponentFensAfterCurrent, seekToCoverageFen } from './CoveragePanel';

describe('coverage fen seek / mainline', () => {
    const pgn = '1. e4 e5 2. Nf3 *';

    it('seeks to opponent node after 2.Nf3', () => {
        const chess = new Chess({ pgn });
        chess.seek(null);
        const afterNf3 = normalizeOpeningFen(
            'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 0 1',
        );
        expect(seekToCoverageFen(chess, afterNf3)).toBe(true);
        expect(normalizeOpeningFen(chess.fen())).toBe(afterNf3);
        expect(chess.currentMove()?.san).toBe('Nf3');
    });

    it('lists mainline opponent fens after the current move', () => {
        const chess = new Chess({ pgn });
        chess.seek(null);
        // From start: after e4 (black), after Nf3 (black)
        const fromStart = mainlineOpponentFensAfterCurrent(chess, 'w');
        expect(fromStart).toHaveLength(2);

        const e4 = chess.firstMove();
        chess.seek(e4);
        const afterE4 = mainlineOpponentFensAfterCurrent(chess, 'w');
        // Next after e4 along mainline: after e5 (white — skipped), after Nf3 (black)
        expect(afterE4).toHaveLength(1);
        expect(afterE4[0]).toContain(' b ');
    });

    it('picks biggest / first / next for 1.e4 e5 2.Nf3-style nodes', () => {
        const nodes = collectOpponentNodes({
            pgn,
            color: OpeningColor.white,
            maxPly: 10,
        });
        const afterE4 = nodes.find((n) => n.ply === 1);
        const afterNf3 = nodes.find((n) => n.ply === 3);
        expect(afterE4).toBeDefined();
        expect(afterNf3).toBeDefined();
        if (!afterE4 || !afterNf3) {
            return;
        }
        const positions = [
            {
                fen: afterE4.fen,
                ply: afterE4.ply,
                order: 0,
                gaps: [
                    {
                        fen: afterE4.fen,
                        san: 'c5',
                        percent: 30,
                        localPercent: 30,
                        games: 100,
                        ply: 1,
                        key: 'a',
                        white: 1,
                        black: 1,
                        draws: 1,
                    },
                ],
            },
            {
                fen: afterNf3.fen,
                ply: afterNf3.ply,
                order: 1,
                gaps: [
                    {
                        fen: afterNf3.fen,
                        san: 'Nc6',
                        percent: 63.3,
                        localPercent: 63.3,
                        games: 100,
                        ply: 3,
                        key: 'b',
                        white: 1,
                        black: 1,
                        draws: 1,
                    },
                ],
            },
        ];
        expect(pickBiggestGapPosition(positions)?.fen).toBe(afterNf3.fen);
        expect(pickFirstGapPosition(positions)?.fen).toBe(afterE4.fen);
        expect(pickNextGapInLine(positions, [afterNf3.fen])?.fen).toBe(afterNf3.fen);
    });
});
