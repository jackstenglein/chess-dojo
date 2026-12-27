import { describe, expect, it } from 'vitest';
import { clockMoment, runMoment } from './moments';

function review(months: Record<string, number | null>) {
    return { period: '2026', total: { minutesSpent: { byPeriod: months } } };
}

describe('clockMoment', () => {
    it('gives the rabbit to a member ahead of the ideal clock', () => {
        expect(
            clockMoment({
                timeManagementRating: { currentRating: 1824, numGames: 10, area: 32234 },
            }),
        ).toEqual({ pace: 'fast', rating: 1824, games: 10 });
    });

    it('gives the turtle to a member behind the ideal clock', () => {
        expect(
            clockMoment({
                timeManagementRating: { currentRating: 1502.6, numGames: 31, area: -8 },
            }),
        ).toEqual({ pace: 'slow', rating: 1502, games: 31 });
    });

    it('stays out under ten games, where the site shows the rating with a question mark', () => {
        expect(
            clockMoment({
                timeManagementRating: { currentRating: 1824, numGames: 9, area: 32234 },
            }),
        ).toBeNull();
    });

    it('stays out without games, without a rating or on the ideal curve', () => {
        expect(clockMoment(null)).toBeNull();
        expect(clockMoment({})).toBeNull();
        expect(
            clockMoment({ timeManagementRating: { currentRating: 1600, numGames: 0, area: 12 } }),
        ).toBeNull();
        expect(
            clockMoment({ timeManagementRating: { currentRating: 0, numGames: 12, area: 12 } }),
        ).toBeNull();
        expect(
            clockMoment({ timeManagementRating: { currentRating: 1600, numGames: 12, area: 0 } }),
        ).toBeNull();
        expect(
            clockMoment({ timeManagementRating: { currentRating: 1600, numGames: 12 } }),
        ).toBeNull();
        expect(
            clockMoment({
                timeManagementRating: { currentRating: 1600, numGames: 12, area: Number.NaN },
            }),
        ).toBeNull();
    });
});

describe('runMoment', () => {
    it('finds the longest unbroken run of months with an hour logged', () => {
        expect(
            runMoment(
                review({
                    '01': 120,
                    '02': 30,
                    '04': 1200,
                    '05': 240,
                    '06': 960,
                    '07': 5147,
                    '08': 4800,
                    '10': 2340,
                    '11': 1860,
                    '12': 240,
                }),
            ),
        ).toEqual({ months: 5, from: '04', to: '08' });
    });

    it('counts a run that reaches December', () => {
        expect(runMoment(review({ '10': 60, '11': 61, '12': 300 }))).toEqual({
            months: 3,
            from: '10',
            to: '12',
        });
    });

    it('stays out under three months in a row', () => {
        expect(runMoment(review({ '01': 600, '02': 600, '04': 600, '05': 59 }))).toBeNull();
        expect(runMoment({})).toBeNull();
    });
});
