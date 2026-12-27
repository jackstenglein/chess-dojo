import { Chess } from '@jackstenglein/chess';
import { OpeningPgnMergeError } from '@jackstenglein/chess-dojo-common/src/openings/mergePgn';
import { describe, expect, it } from 'vitest';
import { mergeImportedPgns } from './importPgn';

function sans(pgn: string): string[] {
    const chess = new Chess({ pgn });
    return chess.history().map((m) => m.san);
}

describe('mergeImportedPgns', () => {
    it('merges a single pasted PGN into the repertoire', () => {
        const { pgn, games } = mergeImportedPgns('1. e4 e5 *', '1. e4 e5 2. Nf3 Nc6 *');
        expect(games).toBe(1);
        expect(sans(pgn)).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
    });

    it('merges every game of a multi-game file as variations', () => {
        const file = [
            '[Event "A"]\n\n1. e4 e5 2. Nf3 *',
            '[Event "B"]\n\n1. e4 c5 2. Nf3 *',
            '[Event "C"]\n\n1. d4 d5 *',
        ].join('\n\n');
        const { pgn, games } = mergeImportedPgns('1. e4 e5 *', file);
        expect(games).toBe(3);
        const chess = new Chess({ pgn });
        expect(chess.history().map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3']);
        expect(pgn).toContain('c5');
        expect(pgn).toContain('d4');
    });

    it('merges into an empty repertoire', () => {
        const { pgn } = mergeImportedPgns('', '1. d4 d5 2. c4 *');
        expect(sans(pgn)).toEqual(['d4', 'd5', 'c4']);
    });

    it('rejects text that is not a PGN', () => {
        expect(() => mergeImportedPgns('1. e4 *', 'this is not a pgn')).toThrow(
            OpeningPgnMergeError,
        );
    });

    it('rejects illegal moves', () => {
        expect(() => mergeImportedPgns('1. e4 *', '1. e4 e5 2. Ke5 *')).toThrow(
            OpeningPgnMergeError,
        );
    });

    it('rejects an illegal move inside a variation', () => {
        expect(() => mergeImportedPgns('1. e4 *', '1. e4 e5 (1... c5 2. Ke5) 2. Nf3 *')).toThrow(
            /illegal move/,
        );
    });

    it('keeps comments and NAGs from the imported PGN', () => {
        const { pgn } = mergeImportedPgns('1. e4 *', '1. e4 {Best by test} e5 $1 *');
        expect(pgn).toContain('Best by test');
        expect(pgn).toContain('$1');
    });

    it('merges a list of course PGNs, each as its own game', () => {
        const { pgn, games } = mergeImportedPgns('1. e4 e5 *', [
            '1. e4 e5 2. Nf3 *',
            '1. d4 d5 *',
            '1. e4 c5 *',
        ]);
        expect(games).toBe(3);
        expect(pgn).toContain('Nf3');
        expect(pgn).toContain('d4');
        expect(pgn).toContain('c5');
    });

    it('skips games without moves when asked to', () => {
        const { games } = mergeImportedPgns('1. e4 *', ['[Event "x"]\n\n*', '1. e4 e5 *'], {
            skipEmpty: true,
        });
        expect(games).toBe(1);
        expect(() =>
            mergeImportedPgns('1. e4 *', ['[Event "x"]\n\n*'], { skipEmpty: true }),
        ).toThrow(/no moves to import/);
    });

    it('rejects a game with no moves', () => {
        expect(() => mergeImportedPgns('1. e4 *', '[Event "x"]\n\n*')).toThrow(/no moves/);
    });

    it('rejects empty input', () => {
        expect(() => mergeImportedPgns('1. e4 *', '   ')).toThrow(OpeningPgnMergeError);
    });

    it('names the failing game and applies nothing in a multi-game file', () => {
        const file = '[Event "A"]\n\n1. e4 e5 *\n\n[Event "B"]\n\n1. e4 e5 2. Ke5 *';
        expect(() => mergeImportedPgns('', file)).toThrow(/Game 2/);
    });

    it('rejects games that start from a different position', () => {
        const fenGame =
            '[FEN "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"]\n[SetUp "1"]\n\n1... e5 *';
        expect(() => mergeImportedPgns('1. e4 *', fenGame)).toThrow(/same position/);
    });
});
