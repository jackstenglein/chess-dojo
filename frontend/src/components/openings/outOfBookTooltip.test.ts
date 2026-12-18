import { describe, expect, it } from 'vitest';
import { formatPlySan, outOfBookTooltipLines } from './outOfBookTooltip';

describe('formatPlySan', () => {
    it('formats white and black plies like the move list', () => {
        expect(formatPlySan(1, 'e4')).toBe('1. e4');
        expect(formatPlySan(2, 'e5')).toBe('1... e5');
        expect(formatPlySan(9, 'Nf3')).toBe('5. Nf3');
        expect(formatPlySan(10, 'a6')).toBe('5... a6');
    });
});

describe('outOfBookTooltipLines', () => {
    it('includes repertoire move when book SANs exist', () => {
        expect(
            outOfBookTooltipLines({
                ply: 9,
                san: 'Nc3',
                fenBefore: 'x',
                bookSans: ['Nf3'],
            }),
        ).toEqual([
            'This was the first deviation from your repertoire.',
            'Your repertoire plays 5. Nf3.',
            'Right-click this move to add it to a repertoire.',
        ]);
    });

    it('omits the repertoire line when there is no book move', () => {
        expect(
            outOfBookTooltipLines({
                ply: 1,
                san: 'a3',
                fenBefore: 'x',
                bookSans: [],
            }),
        ).toEqual([
            'This was the first deviation from your repertoire.',
            'Right-click this move to add it to a repertoire.',
        ]);
    });

    it('joins multiple book SANs', () => {
        const lines = outOfBookTooltipLines({
            ply: 2,
            san: 'c5',
            fenBefore: 'x',
            bookSans: ['e5', 'c6'],
        });
        expect(lines[1]).toBe('Your repertoire plays 1... e5 or 1... c6.');
    });
});
