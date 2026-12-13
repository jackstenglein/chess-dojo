import { describe, expect, it } from 'vitest';
import { collectOurNodes } from '@jackstenglein/chess-dojo-common/src/openings/coverage';
import { bookSansAtFen } from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';
import { OpeningColor } from '@jackstenglein/chess-dojo-common/src/openings/database';

describe('drill position helpers', () => {
    const pgn = '1. e4 e5 2. Nf3 *';

    it('collects white-to-move nodes with book moves for a white repertoire', () => {
        const nodes = collectOurNodes({ pgn, color: OpeningColor.white, maxPly: 10 });
        const start = nodes.find((n) => n.ply === 0);
        expect(start?.bookSans).toContain('e4');
        const afterE5 = nodes.find((n) => n.bookSans.includes('Nf3'));
        expect(afterE5).toBeDefined();
    });

    it('resolves book sans at fen for grading', () => {
        const afterE5 = bookSansAtFen(
            pgn,
            'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1',
        );
        expect(afterE5).toEqual(['Nf3']);
    });
});
