import { Chess } from '@jackstenglein/chess';
import { describe, expect, it } from 'vitest';
import {
    OPENING_SUGGESTIONS,
    OpeningSuggestionTask,
    getOpeningSuggestion,
    resolveSuggestionRequirement,
} from './suggestions';

const range = (...cohorts: string[]) => Object.fromEntries(cohorts.map((c) => [c, 1]));

// Mirrors the Opening tasks in the dev requirements table.
const requirements = [
    {
        id: 'e4-low',
        name: 'Build a Response to 1. e4',
        category: 'Opening',
        counts: range('1100-1200', '1200-1300', '1300-1400'),
    },
    {
        id: 'e4-mid',
        name: 'Build a Response to 1. e4',
        category: 'Opening',
        counts: range('1400-1500', '1500-1600', '1600-1700', '1700-1800'),
    },
    {
        id: 'd4-1300',
        name: 'Build a Response to 1. d4',
        category: 'Opening',
        counts: range('1300-1400'),
    },
    {
        id: 'white-1300',
        name: 'Build a White Repertoire',
        category: 'Opening',
        counts: range('1300-1400'),
    },
    { id: 'nf3c4-empty', name: 'Build a Response to 1. Nf3/c4', category: 'Opening', counts: {} },
    {
        id: 'nf3c4-mid',
        name: 'Build a Response to 1.Nf3/c4',
        category: 'Opening',
        counts: range('1500-1600', '1600-1700', '1700-1800'),
    },
    { id: 'spar-e4', name: 'Spar vs. 1.e4', category: 'Opening', counts: range('1500-1600') },
    {
        id: 'other',
        name: 'Build a Response to 1. e4',
        category: 'Tactics',
        counts: range('1500-1600'),
    },
];

describe('OPENING_SUGGESTIONS', () => {
    it('covers every task once', () => {
        expect(OPENING_SUGGESTIONS.map((s) => s.task).sort()).toEqual(
            [...OpeningSuggestionTask.options].sort(),
        );
    });

    it('uses the requested names', () => {
        expect(OPENING_SUGGESTIONS.map((s) => s.name)).toEqual([
            'White Repertoire',
            'Response to 1. e4',
            'Response to 1. d4',
            'Response to 1. Nf3',
            'Response to 1. c4',
        ]);
    });

    it('makes the white repertoire empty and the responses black starting with white’s move', () => {
        expect(getOpeningSuggestion('white')).toMatchObject({ color: 'white', pgn: '' });
        for (const s of OPENING_SUGGESTIONS.filter((s) => s.task !== 'white')) {
            expect(s.color).toBe('black');
            const chess = new Chess({ pgn: s.pgn });
            expect(chess.history().map((m) => m.san)).toEqual([s.firstMove]);
        }
    });
});

describe('resolveSuggestionRequirement', () => {
    it('picks the requirement for the cohort tier', () => {
        expect(resolveSuggestionRequirement('e4', '1200-1300', requirements)?.id).toBe('e4-low');
        expect(resolveSuggestionRequirement('e4', '1600-1700', requirements)?.id).toBe('e4-mid');
    });

    it('shares the Nf3/c4 requirement and ignores the empty duplicate', () => {
        expect(resolveSuggestionRequirement('nf3', '1500-1600', requirements)?.id).toBe(
            'nf3c4-mid',
        );
        expect(resolveSuggestionRequirement('c4', '1500-1600', requirements)?.id).toBe('nf3c4-mid');
    });

    it('returns undefined when the cohort has no such task', () => {
        expect(resolveSuggestionRequirement('white', '1200-1300', requirements)).toBeUndefined();
        expect(resolveSuggestionRequirement('d4', '1500-1600', requirements)).toBeUndefined();
        expect(resolveSuggestionRequirement('nf3', '1300-1400', requirements)).toBeUndefined();
    });

    it('does not match sparring tasks or other categories', () => {
        expect(resolveSuggestionRequirement('e4', '1500-1600', requirements)?.id).toBe('e4-mid');
    });
});
