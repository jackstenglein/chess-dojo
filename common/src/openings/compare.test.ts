import { Chess } from '@jackstenglein/chess';
import { describe, expect, it } from 'vitest';
import { findFirstDeviation, findFirstDeviationAcross } from './compare';

describe('findFirstDeviation', () => {
    it('returns null when the game stays on the mainline', () => {
        expect(findFirstDeviation('1. e4 e5 2. Nf3 *', ['e4', 'e5', 'Nf3'])).toBeNull();
    });

    it('treats any sibling at a multi-move node as in book', () => {
        // Book plays both e5 and c5 after e4
        const book = '1. e4 e5 (1... c5) 2. Nf3 *';
        expect(findFirstDeviation(book, ['e4', 'c5'])).toBeNull();
        expect(findFirstDeviation(book, ['e4', 'e5', 'Nf3'])).toBeNull();
    });

    it('continues down the matched sibling branch', () => {
        // After c5 the book only has Nf3; after e5 it has Nf3 too in this PGN via mainline
        const book = '1. e4 e5 (1... c5 2. Bb5) 2. Nf3 *';
        expect(findFirstDeviation(book, ['e4', 'c5', 'Bb5'])).toBeNull();
        const deviation = findFirstDeviation(book, ['e4', 'c5', 'Nf3']);
        expect(deviation).toMatchObject({ ply: 3, san: 'Nf3', bookSans: ['Bb5'] });
    });

    it('marks the first ply that matches none of the siblings', () => {
        const deviation = findFirstDeviation('1. e4 e5 *', ['e4', 'c5']);
        expect(deviation).toMatchObject({
            ply: 2,
            san: 'c5',
            bookSans: ['e5'],
        });
        expect(deviation?.fenBefore).toContain(' b ');
    });

    it('deviates immediately when the repertoire is empty', () => {
        expect(findFirstDeviation('', ['e4'])).toMatchObject({
            ply: 1,
            san: 'e4',
            bookSans: [],
        });
    });
});

describe('findFirstDeviationAcross', () => {
    it('stays in book while any active repertoire accepts the move', () => {
        const reps = [
            {
                owner: 'a',
                id: 'e4',
                color: 'white' as const,
                active: true,
                pgn: '1. e4 e5 *',
            },
            {
                owner: 'a',
                id: 'd4',
                color: 'white' as const,
                active: true,
                pgn: '1. d4 d5 *',
            },
        ];
        expect(findFirstDeviationAcross(reps, ['e4', 'e5'], 'white')).toBeNull();
        expect(findFirstDeviationAcross(reps, ['d4', 'd5'], 'white')).toBeNull();
        expect(findFirstDeviationAcross(reps, ['c4'], 'white')).toMatchObject({
            ply: 1,
            san: 'c4',
        });
    });

    it('ignores inactive repertoires by default', () => {
        const reps = [
            {
                owner: 'a',
                id: 'e4',
                color: 'white' as const,
                active: false,
                pgn: '1. e4 *',
            },
        ];
        expect(findFirstDeviationAcross(reps, ['e4'], 'white')).toMatchObject({
            ply: 1,
            san: 'e4',
            bookSans: [],
        });
        expect(
            findFirstDeviationAcross(reps, ['e4'], 'white', { includeInactive: true }),
        ).toBeNull();
    });

    it('only compares repertoires for the played color', () => {
        const reps = [
            {
                owner: 'a',
                id: 'black',
                color: 'black' as const,
                active: true,
                pgn: '1. e4 e5 *',
            },
        ];
        expect(findFirstDeviationAcross(reps, ['e4'], 'white')).toMatchObject({
            ply: 1,
            san: 'e4',
        });
    });

    it('reuses a pre-parsed chess tree when provided', () => {
        const chess = new Chess({ pgn: '1. e4 e5 2. Nc3 *' });
        const deviation = findFirstDeviationAcross(
            [
                {
                    owner: 'a',
                    id: 'e4',
                    color: 'white',
                    active: true,
                    pgn: 'ignored-when-chess-set',
                    chess,
                },
            ],
            ['e4', 'e5', 'Nf3'],
            'white',
        );
        expect(deviation).toMatchObject({ ply: 3, san: 'Nf3', bookSans: ['Nc3'] });
    });
});
