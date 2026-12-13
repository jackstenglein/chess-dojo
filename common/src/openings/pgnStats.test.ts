import { Chess } from '@jackstenglein/chess';
import { describe, expect, it } from 'vitest';
import {
    countMovesInPgn,
    normalizeOpeningFen,
    siblingMoves,
    siblingSans,
} from './pgnStats';

describe('countMovesInPgn', () => {
    it('returns 0 for empty PGN', () => {
        expect(countMovesInPgn('')).toBe(0);
        expect(countMovesInPgn(undefined)).toBe(0);
        expect(countMovesInPgn('   ')).toBe(0);
    });

    it('counts a mainline', () => {
        expect(countMovesInPgn('1. e4 e5 2. Nf3 *')).toBe(3);
    });

    it('counts every branch, including nested variations', () => {
        // Main: e4 e5 Nf3; variation on move 1: d4; variation on e5: c5
        expect(countMovesInPgn('1. e4 e5 (1... c5) 2. Nf3 (1. d4) *')).toBe(5);
    });
});

describe('siblingMoves / siblingSans', () => {
    it('lists mainline and variation first moves at the root', () => {
        const chess = new Chess({ pgn: '1. e4 (1. d4) e5 *' });
        expect(siblingSans(chess, null).sort()).toEqual(['d4', 'e4']);
    });

    it('lists alternatives after a parent move', () => {
        const chess = new Chess({ pgn: '1. e4 e5 (1... c5) *' });
        const e4 = chess.firstMove();
        expect(e4?.san).toBe('e4');
        expect(siblingSans(chess, e4).sort()).toEqual(['c5', 'e5']);
        expect(siblingMoves(chess, e4).map((m) => m.san).sort()).toEqual(['c5', 'e5']);
    });
});

describe('normalizeOpeningFen', () => {
    it('zeros clocks like the explorer', () => {
        const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
        expect(normalizeOpeningFen(fen).endsWith('0 1')).toBe(true);
    });
});
