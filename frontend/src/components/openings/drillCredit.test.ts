import { RequirementCategory, ScoreboardDisplay, type Requirement } from '@/database/requirement';
import { describe, expect, it } from 'vitest';
import { planDrillCredits, splitMinutesByCards, type DrilledRepertoire } from './drillCredit';

const cohort = '1500-1600';

function requirement(id: string, name: string, display = ScoreboardDisplay.Minutes): Requirement {
    return {
        id,
        category: RequirementCategory.Opening,
        name,
        scoreboardDisplay: display,
        counts: { [cohort]: 1000 },
    } as unknown as Requirement;
}

const requirements = [
    requirement('white', 'Build a White Repertoire'),
    requirement('e4', 'Build a Response to 1. e4'),
    requirement('d4', 'Build a Response to 1. d4', ScoreboardDisplay.ProgressBar),
];

const linked = (name: string, task: 'white' | 'e4' | 'd4', owner = 'alice'): DrilledRepertoire => ({
    owner,
    name,
    trainingPlan: { task },
});

describe('splitMinutesByCards', () => {
    it('splits in proportion to cards and always adds up', () => {
        expect(splitMinutesByCards(10, [5, 5])).toEqual([5, 5]);
        expect(splitMinutesByCards(10, [3, 1])).toEqual([8, 2]);
        const shares = splitMinutesByCards(7, [1, 1, 1]);
        expect(shares.reduce((a, b) => a + b, 0)).toBe(7);
        expect(shares.sort()).toEqual([2, 2, 3]);
    });

    it('gives a leftover minute to the larger remainder, then the larger group', () => {
        expect(splitMinutesByCards(3, [2, 1])).toEqual([2, 1]);
        expect(splitMinutesByCards(1, [1, 3])).toEqual([0, 1]);
        expect(splitMinutesByCards(1, [2, 2])).toEqual([1, 0]);
    });

    it('handles no cards', () => {
        expect(splitMinutesByCards(5, [0, 0])).toEqual([0, 0]);
    });
});

describe('planDrillCredits', () => {
    const base = { username: 'alice', cohort, requirements };

    it('credits a single linked repertoire with the whole session', () => {
        const credits = planDrillCredits({
            ...base,
            minutes: 6,
            cardsByRepertoire: new Map([['alice/a', 10]]),
            repertoires: new Map([['alice/a', linked('My e4', 'e4')]]),
        });
        expect(credits).toHaveLength(1);
        expect(credits[0]).toMatchObject({ minutes: 6, cards: 10, repertoireName: 'My e4' });
        expect(credits[0].requirement.id).toBe('e4');
    });

    it('splits the time between linked repertoires by cards drilled', () => {
        const credits = planDrillCredits({
            ...base,
            minutes: 10,
            cardsByRepertoire: new Map([
                ['alice/a', 15],
                ['alice/b', 5],
            ]),
            repertoires: new Map([
                ['alice/a', linked('White', 'white')],
                ['alice/b', linked('e4', 'e4')],
            ]),
        });
        expect(credits.map((c) => [c.requirement.id, c.minutes])).toEqual([
            ['white', 8],
            ['e4', 2],
        ]);
    });

    it('credits nothing for unlinked or shared repertoires, and drops their share of time', () => {
        const credits = planDrillCredits({
            ...base,
            minutes: 10,
            cardsByRepertoire: new Map([
                ['alice/a', 5],
                ['alice/b', 5],
                ['bob/c', 5],
                ['alice/d', 5],
            ]),
            repertoires: new Map([
                ['alice/a', linked('e4', 'e4')],
                ['alice/b', { owner: 'alice', name: 'Plain' }],
                ['bob/c', linked('Bob e4', 'e4', 'bob')],
                ['alice/d', linked('White', 'white')],
            ]),
        });
        expect(credits.map((c) => [c.requirement.id, c.minutes])).toEqual([
            ['e4', 3],
            ['white', 2],
        ]);
    });

    it('credits nothing without any linked repertoire', () => {
        expect(
            planDrillCredits({
                ...base,
                minutes: 5,
                cardsByRepertoire: new Map([['alice/a', 3]]),
                repertoires: new Map([['alice/a', { owner: 'alice', name: 'Plain' }]]),
            }),
        ).toEqual([]);
    });

    it('skips a task the current cohort does not have', () => {
        expect(
            planDrillCredits({
                ...base,
                cohort: '1000-1100',
                minutes: 5,
                cardsByRepertoire: new Map([['alice/a', 3]]),
                repertoires: new Map([['alice/a', linked('e4', 'e4')]]),
            }),
        ).toEqual([]);
    });

    it('drops a minutes task that rounds to zero but keeps a count task', () => {
        const credits = planDrillCredits({
            ...base,
            minutes: 1,
            cardsByRepertoire: new Map([
                ['alice/a', 10],
                ['alice/b', 1],
                ['alice/c', 1],
            ]),
            repertoires: new Map([
                ['alice/a', linked('White', 'white')],
                ['alice/b', linked('e4', 'e4')],
                ['alice/c', linked('d4', 'd4')],
            ]),
        });
        expect(credits.map((c) => [c.requirement.id, c.minutes, c.cards])).toEqual([
            ['white', 1, 10],
            ['d4', 0, 1],
        ]);
    });
});
