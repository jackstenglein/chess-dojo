import { formatTime } from '@/database/requirement';
import { describe, expect, it } from 'vitest';
import { buildPostmortemCard, PostmortemCardLabels, YearReviewCardSource } from './cardModel';
import {
    assertLongName,
    cyrillicYear,
    devWireYear,
    largeYear,
    noRatingHistory,
    noRatings,
    ratingDown,
    ratingOnly,
    strongYear,
    thinYear,
} from './cardModel.fixtures';
import { fitDisplayName, NAME_MIN_SCALE } from './fitText';

function timeLabel(key: string, values?: Record<string, string | number>): string {
    if (key === 'timeMinutes') {
        return `${values?.minutes ?? 0}m`;
    }
    if (key === 'timeHours') {
        return `${values?.hours ?? 0}h`;
    }
    return `${values?.hours ?? 0}h ${values?.minutes ?? 0}m`;
}

function labels(): PostmortemCardLabels {
    return {
        eyebrow: (period) => `ChessDojo Postmortem ${period}`,
        cohort: (cohort) => `${cohort} cohort`,
        heroRating: 'rating points gained',
        heroRatingSub: ({ system, start, current }) => `${system}: ${start} → ${current}`,
        heroGraduations: (count) => (count === 1 ? 'graduation' : 'graduations'),
        heroHours: 'hours of training',
        heroPoints: 'Dojo points',
        rowTime: 'Time trained',
        rowPoints: 'Dojo points',
        rowGames: 'Games',
        rowGraduations: 'Graduations',
        rowRating: 'Rating',
        percentilePoints: (percent) => `More Dojo points than ${percent}% of active Dojo members`,
        percentileTime: (percent) => `More training time than ${percent}% of active Dojo members`,
        formatSystem: (system) => (system === 'CHESSCOM' ? 'Chess.com Rapid' : system),
        formatMinutes: (minutes) => formatTime(minutes, timeLabel),
    };
}

function card(review: YearReviewCardSource, locale = 'en') {
    return buildPostmortemCard(review, labels(), locale);
}

describe('buildPostmortemCard hero rules', () => {
    it('uses a preferred rating gain when the member has history', () => {
        const result = card(strongYear);
        expect(result?.hero).toEqual({
            id: 'rating',
            value: '+180',
            label: 'rating points gained',
            detail: 'Chess.com Rapid: 1,500 → 1,680',
        });
        expect(result?.rows.map((row) => row.id)).toEqual([
            'time',
            'points',
            'games',
            'graduations',
        ]);
        expect(result?.rows.map((row) => row.value)).toEqual(['140h', '842.4', '86', '2']);
    });

    it('ignores a rating gain when startRating is 0', () => {
        const result = card(noRatingHistory);
        expect(result?.hero.id).toBe('time');
        expect(result?.hero.value).toBe('83');
        expect(result?.hero.label).toBe('hours of training');
        expect(result?.rows.find((row) => row.id === 'rating')?.value).toBe(
            '1,720 Chess.com Rapid',
        );
        expect(result?.hero.value.startsWith('+')).toBe(false);
        expect(JSON.stringify(result)).not.toContain('+1,720');
    });

    it('does not print a rating that fell as a loss', () => {
        const result = card(ratingDown);
        expect(result?.hero.id).toBe('time');
        expect(result?.hero.value).toBe('100');
        const rating = result?.rows.find((row) => row.id === 'rating');
        expect(rating?.value).toBe('1,650 Chess.com Rapid');
        expect(rating?.value).not.toContain('-');
        expect(result?.rows.map((row) => row.id)).toEqual(['points', 'games', 'rating']);
    });

    it('uses graduations when there is no qualifying rating gain', () => {
        const result = card(noRatings);
        expect(result?.hero).toMatchObject({
            id: 'graduations',
            value: '2',
            label: 'graduations',
        });
        expect(result?.rows.map((row) => row.id)).not.toContain('graduations');
        expect(result?.rows.map((row) => row.id)).toEqual(['time', 'points', 'games']);
    });

    it('uses one graduation as a singular label', () => {
        const result = card({
            ...noRatings,
            graduations: ['1200-1300'],
        });
        expect(result?.hero.label).toBe('graduation');
        expect(result?.hero.value).toBe('1');
    });

    it('floors training hours and skips the time row when hours are the hero', () => {
        const result = card({
            displayName: 'Hour',
            period: '2025',
            currentCohort: '1000-1100',
            graduations: [],
            total: {
                minutesSpent: { total: { value: 119, percentile: 10 } },
                dojoPoints: { total: { value: 1, percentile: 10 } },
                games: { total: { value: 0 } },
            },
        });
        expect(result?.hero).toMatchObject({ id: 'time', value: '1', label: 'hours of training' });
        expect(result?.rows.map((row) => row.id)).toEqual(['points']);
    });

    it('uses Dojo points when nothing above them qualifies', () => {
        const result = card({
            displayName: 'Points',
            period: '2025',
            currentCohort: '1000-1100',
            graduations: [],
            total: {
                minutesSpent: { total: { value: 59, percentile: 10 } },
                dojoPoints: { total: { value: 12.34, percentile: 10 } },
                games: { total: { value: 4 } },
            },
        });
        expect(result?.hero).toMatchObject({ id: 'points', value: '12.3', label: 'Dojo points' });
        expect(result?.rows.map((row) => row.id)).toEqual(['time', 'games']);
        expect(result?.rows[0]?.value).toBe('59m');
    });

    it('ignores a non-preferred rating gain', () => {
        const result = card({
            ...noRatings,
            ratings: {
                LICHESS: {
                    isPreferred: false,
                    startRating: 1400,
                    currentRating: { value: 2000 },
                    ratingChange: 600,
                },
            },
        });
        expect(result?.hero.id).toBe('graduations');
        expect(result?.rows.map((row) => row.id)).not.toContain('rating');
    });
});

describe('buildPostmortemCard rows and empty years', () => {
    it('keeps at most four rows, in time, points, games, graduations, rating order', () => {
        const result = card(strongYear);
        expect(result?.rows).toHaveLength(4);
        expect(result?.rows.map((row) => row.label)).toEqual([
            'Time trained',
            'Dojo points',
            'Games',
            'Graduations',
        ]);
    });

    it('returns null when the only figure is the hero', () => {
        expect(card(ratingOnly)).toBeNull();
        expect(card(thinYear)).toBeNull();
        expect(
            card({
                displayName: 'Only hours',
                period: '2025',
                total: { minutesSpent: { total: { value: 180 } } },
            }),
        ).toBeNull();
        expect(
            card({
                displayName: 'Only graduations',
                period: '2025',
                graduations: ['a', 'b'],
            }),
        ).toBeNull();
    });

    it('returns null for an empty review and for the dev wire shape', () => {
        expect(card({})).toBeNull();
        expect(card(devWireYear)).toBeNull();
        expect(
            card({
                graduations: null,
                ratings: null,
                total: {
                    dojoPoints: null,
                    minutesSpent: { total: null },
                    games: {},
                },
            }),
        ).toBeNull();
    });

    it('keeps a short and a long name, including one outside Latin', () => {
        expect(card({ ...strongYear, displayName: 'Ada' })?.displayName).toBe('Ada');
        expect('Ada'.length).toBe(3);
        expect(card({ ...strongYear, displayName: 'Christina Alexandrou' })?.displayName).toBe(
            'Christina Alexandrou',
        );
        expect('Christina Alexandrou').toHaveLength(20);
        expect(card(largeYear)?.displayName).toBe(assertLongName());
        expect(card(cyrillicYear)?.displayName).toBe('Александра Иванова');
    });

    it('omits a blank cohort and a missing name', () => {
        const result = card({ ...strongYear, currentCohort: '   ', displayName: null });
        expect(result?.cohort).toBeNull();
        expect(result?.displayName).toBe('');
        expect(card(strongYear)?.cohort).toBe('1400-1500 cohort');
    });
});

describe('buildPostmortemCard percentiles', () => {
    it('picks the higher floored percentile at 50 or more', () => {
        const result = card(strongYear);
        expect(result?.percentile).toBe('More Dojo points than 91% of active Dojo members');
    });

    it('uses training time when that percentile is higher', () => {
        const result = card(noRatings);
        expect(result?.percentile).toBe('More training time than 80% of active Dojo members');
    });

    it('treats equal floored percentiles as Dojo points', () => {
        const result = card({
            ...noRatings,
            total: {
                dojoPoints: { total: { value: 10, percentile: 80.2 } },
                minutesSpent: { total: { value: 4000, percentile: 80.9 } },
                games: { total: { value: 5 } },
            },
        });
        expect(result?.percentile).toBe('More Dojo points than 80% of active Dojo members');
    });

    it('includes 50 and drops 49.9', () => {
        const atFifty = card({
            ...noRatings,
            total: {
                dojoPoints: { total: { value: 10, percentile: 50 } },
                minutesSpent: { total: { value: 4000, percentile: 10 } },
                games: { total: { value: 1 } },
            },
        });
        expect(atFifty?.percentile).toBe('More Dojo points than 50% of active Dojo members');

        const below = card({
            ...noRatings,
            total: {
                dojoPoints: { total: { value: 10, percentile: 49.9 } },
                minutesSpent: { total: { value: 4000, percentile: 10 } },
                games: { total: { value: 1 } },
            },
        });
        expect(below?.percentile).toBeNull();
    });

    it('ignores a percentile whose own total is zero, missing, or not finite', () => {
        expect(card(devWireYear)).toBeNull();
        const result = card({
            ...noRatings,
            total: {
                dojoPoints: { total: { value: 0, percentile: 99 } },
                minutesSpent: { total: { value: 4000, percentile: Number.NaN } },
                games: { total: { value: 2 } },
            },
        });
        expect(result?.percentile).toBeNull();
        expect(
            card({
                ...noRatings,
                total: {
                    dojoPoints: { total: { value: 8, percentile: Number.POSITIVE_INFINITY } },
                    minutesSpent: { total: { value: 4000, percentile: -4 } },
                    games: { total: { value: 2 } },
                },
            })?.percentile,
        ).toBeNull();
    });
});

describe('buildPostmortemCard number formatting', () => {
    it('formats large figures in en and de', () => {
        const en = card(largeYear, 'en');
        const de = card(largeYear, 'de');
        expect(en?.hero.value).toBe('+1,234,567.5');
        expect(de?.hero.value).toBe('+1.234.567,5');
        // Floored like the story, so the card never shows more than the member has.
        expect(en?.rows.find((row) => row.id === 'points')?.value).toBe('1,000.2');
        expect(de?.rows.find((row) => row.id === 'points')?.value).toBe('1.000,2');
        expect(en?.rows.find((row) => row.id === 'games')?.value).toBe('1,234,567');
        expect(de?.rows.find((row) => row.id === 'games')?.value).toBe('1.234.567');
    });

    it('shows at most one decimal for Dojo points', () => {
        expect(card(strongYear)?.rows.find((row) => row.id === 'points')?.value).toBe('842.4');
    });
});

describe('fitDisplayName', () => {
    function widthOf(unit: number) {
        return (text: string, scale: number) => Array.from(text).length * unit * scale;
    }

    it('keeps a 3-character name at full size', () => {
        const fitted = fitDisplayName('Ada', 1000, widthOf(10));
        expect(fitted).toEqual({ text: 'Ada', scale: 1 });
    });

    it('shrinks a 20-character name in steps until it fits', () => {
        const name = 'Christina Alexandrou';
        expect(name).toHaveLength(20);
        const measure = widthOf(20);
        expect(measure(name, 1)).toBeGreaterThan(320);
        expect(measure(name, 0.8)).toBe(320);
        expect(fitDisplayName(name, 320, measure)).toEqual({ text: name, scale: 0.8 });
    });

    it('cuts a 40-character name at 60% with an ellipsis', () => {
        const name = assertLongName();
        const measure = widthOf(50);
        const fitted = fitDisplayName(name, 200, measure);
        expect(fitted.scale).toBe(NAME_MIN_SCALE);
        expect(fitted.text.endsWith('…')).toBe(true);
        expect(fitted.text.length).toBeLessThan(name.length);
        expect(measure(fitted.text, fitted.scale)).toBeLessThanOrEqual(200);
    });

    it('fits a name written outside the Latin subset', () => {
        const name = 'Александра Иванова';
        const fitted = fitDisplayName(name, 10_000, widthOf(12));
        expect(fitted).toEqual({ text: name, scale: 1 });

        const tight = fitDisplayName(name, 30, widthOf(20));
        expect(tight.scale).toBe(NAME_MIN_SCALE);
        expect(tight.text.endsWith('…')).toBe(true);
        expect(Array.from(tight.text).length).toBeGreaterThan(1);
    });
});
