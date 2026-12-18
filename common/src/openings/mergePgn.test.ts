import { Chess } from '@jackstenglein/chess';
import { describe, expect, it } from 'vitest';
import { OpeningPgnMergeError, mergeOpeningPgns } from './mergePgn';
import { siblingMoves } from './pgnStats';

describe('mergeOpeningPgns', () => {
    it('keeps existing moves and extends with new course moves', () => {
        const merged = mergeOpeningPgns('1. e4 e5 2. Nf3 *', '1. e4 e5 2. Nf3 Nc6 *');
        const chess = new Chess({ pgn: merged });
        chess.seek(null);
        const history = chess.history();
        expect(history.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
    });

    it('adds diverging course moves as variations without dropping the main line', () => {
        const merged = mergeOpeningPgns('1. e4 e5 2. Nf3 *', '1. e4 e5 2. Bc4 *');
        const chess = new Chess({ pgn: merged });
        chess.seek(null);
        const history = chess.history();
        expect(history[2]?.san).toBe('Nf3');
        const afterE5 = history[1];
        const siblings = siblingMoves(chess, afterE5);
        expect(siblings.map((m) => m.san).sort()).toEqual(['Bc4', 'Nf3']);
    });

    it('appends comments when both trees have one on the same move', () => {
        const merged = mergeOpeningPgns(
            '1. e4 { repertoire note } e5 *',
            '1. e4 { course note } c5 *',
        );
        const chess = new Chess({ pgn: merged });
        chess.seek(null);
        const e4 = chess.history()[0];
        expect(e4.commentAfter).toContain('repertoire note');
        expect(e4.commentAfter).toContain('course note');
        const siblings = siblingMoves(chess, e4);
        expect(siblings.map((m) => m.san).sort()).toEqual(['c5', 'e5']);
    });

    it('preserves existing NAGs and unions course NAGs', () => {
        const merged = mergeOpeningPgns('1. e4 $1 e5 *', '1. e4 $3 c5 *');
        const chess = new Chess({ pgn: merged });
        chess.seek(null);
        const e4 = chess.history()[0];
        expect(e4.nags).toEqual(expect.arrayContaining(['$1', '$3']));
    });

    it('merges multiple incoming course PGNs into one tree', () => {
        const merged = mergeOpeningPgns('1. e4 *', [
            '1. e4 e5 *',
            '1. e4 c5 *',
            '1. e4 e5 2. Nf3 *',
        ]);
        const chess = new Chess({ pgn: merged });
        chess.seek(null);
        const e4 = chess.history()[0];
        expect(e4.san).toBe('e4');
        const black = siblingMoves(chess, e4);
        expect(black.map((m) => m.san).sort()).toEqual(['c5', 'e5']);
        const e5 = black.find((m) => m.san === 'e5');
        expect(e5).toBeDefined();
        if (!e5) {
            return;
        }
        expect(siblingMoves(chess, e5).map((m) => m.san)).toContain('Nf3');
    });

    it('throws when start positions differ', () => {
        expect(() =>
            mergeOpeningPgns(
                '1. e4 *',
                '[FEN "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"]\n[SetUp "1"]\n\n1... e5 *',
            ),
        ).toThrow(OpeningPgnMergeError);
    });

    it('returns the incoming tree when the base repertoire is empty', () => {
        const merged = mergeOpeningPgns('', '1. d4 d5 2. c4 *');
        const chess = new Chess({ pgn: merged });
        chess.seek(null);
        expect(chess.history().map((m) => m.san)).toEqual(['d4', 'd5', 'c4']);
    });
});
