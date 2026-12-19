import { getOpeningSuggestion, OPENING_SUGGESTIONS } from '@/database/openings';
import { describe, expect, it } from 'vitest';
import { suggestionThumbnail } from './suggestionThumbnail';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('suggestionThumbnail', () => {
    it('shows the start position from white for the white repertoire', () => {
        expect(suggestionThumbnail(getOpeningSuggestion('white'))).toEqual({
            fen: START,
            orientation: 'white',
        });
    });

    it('shows the position after the first move, from black, for each response', () => {
        const fens = Object.fromEntries(
            OPENING_SUGGESTIONS.filter((s) => s.task !== 'white').map((s) => [
                s.task,
                suggestionThumbnail(s),
            ]),
        );
        expect(fens.e4.fen).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
        expect(fens.d4.fen).toContain('3P4');
        expect(fens.nf3.fen).toContain('RNBQKB1R b');
        expect(fens.c4.fen).toContain('2P5');
        for (const thumbnail of Object.values(fens)) {
            expect(thumbnail.orientation).toBe('black');
        }
    });
});
