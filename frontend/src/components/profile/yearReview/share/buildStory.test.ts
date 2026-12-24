import { describe, expect, it } from 'vitest';
import {
    buildStory,
    dataSlideIds,
    englishStyleLine,
    hasWrapped,
    memberStyle,
    ratingTrend,
    StoryLabels,
    StorySlide,
    STYLE_COPY,
} from './buildStory';
import { YearReviewCardSource } from './cardModel';
import { ratingDown } from './cardModel.fixtures';
import {
    allRounderYear,
    everySlideYear,
    tacticianAt35,
    tacticianJustUnder35,
    threeSlideYear,
    twoSlideYear,
    welcomeYear,
    wireYear,
} from './story.fixtures';

function labels(audience: 'owner' | 'visitor' = 'owner'): StoryLabels {
    return {
        audience,
        coverOwner: ({ name, year }) => `${name}, your ${year} in the Dojo`,
        coverVisitor: ({ name, year }) => `${name}'s ${year} in the Dojo`,
        timePercentile: (percent) => `More training time than ${percent}% of active Dojo members`,
        biggestMonth: ({ month, time }) => `${month}, ${time}`,
        focus: ({ category, percent }) => `${category} was ${percent}% of the year's training`,
        pointsPercentile: (percent) => `More Dojo points than ${percent}% of active Dojo members`,
        win: 'Wins',
        draw: 'Draws',
        loss: 'Losses',
        analysis: 'Analyses',
        ratingLine: ({ system, start, current }) => `${system}: ${start} → ${current}`,
        graduations: (count) => `${count} graduations`,
        styleTitle: (id) => STYLE_COPY[id].title,
        styleLine: ({ id, percent, name }) => englishStyleLine(id, percent, name, audience),
        formatMinutes: (minutes) => `${minutes} minutes`,
        formatCategory: (category) => `cat:${category}`,
        formatSystem: (system) => `sys:${system}`,
        clockHeadline: (pace) => `plays ${pace}`,
        clockBody: (pace) => `body ${pace}`,
        clockRating: 'time management rating',
        clockGames: (count) => `${count} clock games`,
        runLabel: (months) => `${months} months in a row`,
        runSentence: ({ from, to }) => `${from} to ${to}`,
    };
}

function ids(review: YearReviewCardSource): string[] {
    return buildStory(review, labels(), 'en').map((slide) => slide.id);
}

function slide<T extends StorySlide['id']>(
    review: YearReviewCardSource,
    id: T,
    audience: 'owner' | 'visitor' = 'owner',
): Extract<StorySlide, { id: T }> {
    const found = buildStory(review, labels(audience), 'en').find((item) => item.id === id);
    if (found?.id !== id) {
        throw new Error(`missing ${id}`);
    }
    return found as Extract<StorySlide, { id: T }>;
}

describe('buildStory', () => {
    it('builds every slide for a full year, in order', () => {
        const story = buildStory(everySlideYear, labels(), 'en');
        expect(story.map((item) => item.id)).toEqual([
            'cover',
            'time',
            'biggestMonth',
            'run',
            'focus',
            'topTasks',
            'points',
            'games',
            'rating',
            'graduations',
            'style',
            'summary',
        ]);
        expect(dataSlideIds(everySlideYear)).toEqual([
            'time',
            'biggestMonth',
            'focus',
            'topTasks',
            'points',
            'games',
            'rating',
            'graduations',
            'style',
        ]);
        expect(hasWrapped(everySlideYear)).toBe(true);

        expect(slide(everySlideYear, 'cover').title).toBe('Ada Lovelace, your 2026 in the Dojo');
        expect(slide(everySlideYear, 'time')).toMatchObject({
            value: '8400 minutes',
            sentence: 'More training time than 73% of active Dojo members',
        });
        const biggestMonth = slide(everySlideYear, 'biggestMonth');
        expect(biggestMonth.monthKey).toBe('12');
        expect(biggestMonth.month).toBe('December');
        expect(biggestMonth.minutes).toBe(2000);
        expect(biggestMonth.bars).toHaveLength(12);
        expect(biggestMonth.bars[0]).toEqual({ key: '01', minutes: 400 });
        expect(biggestMonth.bars[11]).toEqual({ key: '12', minutes: 2000 });
        expect(slide(everySlideYear, 'focus')).toMatchObject({
            categoryKey: 'Tactics',
            category: 'cat:Tactics',
            percent: 50,
            sentence: "cat:Tactics was 50% of the year's training",
        });
        expect(slide(everySlideYear, 'focus').bars.map((bar) => bar.key)).toEqual([
            'Tactics',
            'Endgame',
            'Games + Analysis',
        ]);
        expect(slide(everySlideYear, 'topTasks').tasks.map((task) => task.name)).toEqual([
            'Puzzle Storm',
            'Endgame Trainer',
            'Annotated Games',
        ]);
        expect(slide(everySlideYear, 'points')).toMatchObject({
            value: '842.4',
            percent: 91,
            sentence: 'More Dojo points than 91% of active Dojo members',
        });
        expect(slide(everySlideYear, 'games')).toMatchObject({
            total: '86',
            stats: [
                { id: 'win', count: 40 },
                { id: 'draw', count: 16 },
                { id: 'loss', count: 30 },
                { id: 'analysis', count: 22 },
            ],
        });
        expect(slide(everySlideYear, 'rating')).toMatchObject({
            change: '+180',
            line: 'sys:CHESSCOM: 1,500 → 1,680',
        });
        expect(slide(everySlideYear, 'graduations')).toMatchObject({
            count: 2,
            cohorts: ['1400-1500', '1500-1600'],
        });
        expect(slide(everySlideYear, 'style')).toMatchObject({
            styleId: 'tactician',
            title: 'The Tactician',
            line: '50% of your training was tactics',
        });
    });

    it('adds the clock slide after the games when the member has a time management rating', () => {
        const fast = buildStory(everySlideYear, labels(), 'en', {
            user: { timeManagementRating: { currentRating: 1824.6, numGames: 14, area: 32234 } },
        });
        const order = fast.map((item) => item.id);
        expect(order.indexOf('clock')).toBe(order.indexOf('games') + 1);
        const clock = fast.find((item) => item.id === 'clock');
        expect(clock).toMatchObject({
            pace: 'fast',
            headline: 'plays fast',
            body: 'body fast',
            rating: '1,824',
            ratingLabel: 'time management rating',
            games: '14',
            gamesLabel: '14 clock games',
        });

        const slow = buildStory(everySlideYear, labels(), 'en', {
            user: { timeManagementRating: { currentRating: 1500, numGames: 30, area: -1 } },
        });
        expect(slow.find((item) => item.id === 'clock')).toMatchObject({ pace: 'slow' });

        // No rating, no games or a flat curve: the story plays without the slide.
        for (const user of [
            null,
            {},
            { timeManagementRating: null },
            { timeManagementRating: { currentRating: 1500, numGames: 0, area: 10 } },
            { timeManagementRating: { currentRating: 1500, numGames: 12, area: 0 } },
        ]) {
            expect(ids(everySlideYear)).not.toContain('clock');
            expect(
                buildStory(everySlideYear, labels(), 'en', { user }).some(
                    (item) => item.id === 'clock',
                ),
            ).toBe(false);
        }
        // The clock and the run ride along. They do not make a thin year a Wrapped.
        expect(dataSlideIds(everySlideYear)).not.toContain('clock');
        expect(dataSlideIds(everySlideYear)).not.toContain('run');
    });

    it('counts the longest run of months with an hour or more', () => {
        const run = slide(everySlideYear, 'run');
        expect(run.months).toBeGreaterThanOrEqual(3);
        expect(run.value).toBe(String(run.months));
        expect(run.label).toBe(`${run.months} months in a row`);
        expect(Number(run.to) - Number(run.from) + 1).toBe(run.months);
        expect(run.bars).toHaveLength(12);
        for (const bar of run.bars) {
            if (bar.key >= run.from && bar.key <= run.to) {
                expect(bar.minutes).toBeGreaterThanOrEqual(60);
            }
        }
    });

    it('uses the member name for a visitor on the cover and the style line', () => {
        expect(slide(everySlideYear, 'cover', 'visitor').title).toBe(
            "Ada Lovelace's 2026 in the Dojo",
        );
        expect(slide(everySlideYear, 'style', 'visitor').line).toBe(
            "50% of Ada Lovelace's training was tactics",
        );
    });

    it('names the winning month in the requested locale and keeps an earlier tie', () => {
        expect(slide(everySlideYear, 'biggestMonth').month).toBe('December');
        const german = buildStory(everySlideYear, labels(), 'de').find(
            (item) => item.id === 'biggestMonth',
        );
        expect(german?.id).toBe('biggestMonth');
        if (german?.id === 'biggestMonth') {
            expect(german.month).toBe('Dezember');
        }

        const tied: YearReviewCardSource = {
            period: '2026',
            displayName: 'Ada',
            total: { minutesSpent: { byPeriod: { '06': 100, '01': 100, '13': 999, '1': 999 } } },
        };
        expect(slide(tied, 'biggestMonth').monthKey).toBe('01');
    });

    it('needs three data slides', () => {
        expect(dataSlideIds(threeSlideYear)).toEqual(['time', 'points', 'games']);
        expect(hasWrapped(threeSlideYear)).toBe(true);
        expect(dataSlideIds(twoSlideYear)).toEqual(['time', 'points']);
        expect(hasWrapped(twoSlideYear)).toBe(false);
        expect(ids(twoSlideYear)).toEqual(['cover', 'time', 'points', 'summary']);
    });

    it('skips a slide whose rule fails', () => {
        const bare: YearReviewCardSource = {
            period: '2026',
            displayName: 'Ada',
            graduations: null,
            total: {
                minutesSpent: { total: { value: 59, percentile: 90 } },
                dojoPoints: { total: { value: 0, percentile: 90 } },
                games: { total: { value: 0, percentile: 90 } },
            },
        };
        expect(dataSlideIds(bare)).toEqual([]);

        const oneMonth: YearReviewCardSource = {
            ...bare,
            total: { minutesSpent: { total: { value: 120 }, byPeriod: { '03': 120 } } },
        };
        expect(dataSlideIds(oneMonth)).toEqual(['time']);

        const twoTasks: YearReviewCardSource = {
            ...bare,
            total: {
                minutesSpent: { total: { value: 120 }, byTask: { Alpha: 10, Beta: 20 } },
            },
        };
        expect(dataSlideIds(twoTasks)).toEqual(['time']);

        expect(dataSlideIds(ratingDown)).not.toContain('rating');
        const noHistory: YearReviewCardSource = {
            ratings: {
                CHESSCOM: {
                    isPreferred: true,
                    startRating: 0,
                    ratingChange: 1500,
                    currentRating: { value: 1500 },
                },
            },
        };
        expect(dataSlideIds(noHistory)).not.toContain('rating');
    });

    it('floors percentiles and omits them under 50', () => {
        const low: YearReviewCardSource = {
            period: '2026',
            displayName: 'Ada',
            total: {
                minutesSpent: { total: { value: 120, percentile: 49.9 } },
                dojoPoints: { total: { value: 8, percentile: 50 } },
            },
        };
        expect(slide(low, 'time').sentence).toBeNull();
        expect(slide(low, 'points').sentence).toBe(
            'More Dojo points than 50% of active Dojo members',
        );
    });

    it('never says the top member did more than everyone', () => {
        const top: YearReviewCardSource = {
            period: '2026',
            displayName: 'Ada',
            total: {
                minutesSpent: { total: { value: 90000, percentile: 100 } },
                dojoPoints: { total: { value: 900, percentile: 100 } },
            },
        };
        expect(slide(top, 'time').sentence).toBe(
            'More training time than 99% of active Dojo members',
        );
        expect(slide(top, 'points').percent).toBe(99);
    });

    it('ignores Graduation, Non-Dojo, Suggested Tasks, and Pinned Tasks', () => {
        const review: YearReviewCardSource = {
            period: '2026',
            displayName: 'Ada',
            total: {
                minutesSpent: {
                    total: { value: 1000 },
                    byCategory: {
                        Graduation: 700,
                        'Non-Dojo': 100,
                        'Suggested Tasks': 50,
                        'Pinned Tasks': 50,
                        Tactics: 100,
                    },
                },
            },
        };
        expect(slide(review, 'focus').categoryKey).toBe('Tactics');
        expect(slide(review, 'focus').percent).toBe(10);
        expect(memberStyle(review)?.id).toBe('allRounder');
    });

    it('draws the rating line from dated points, in order', () => {
        expect(ratingTrend(null)).toEqual([]);
        expect(
            ratingTrend([
                { date: '2026-01-01T00:00:00Z', rating: 1500 },
                { date: '2026-03-01T00:00:00Z', rating: 1520 },
            ]),
        ).toEqual([]);
        const trend = ratingTrend([
            { date: '2026-12-31T00:00:00Z', rating: 1700 },
            null,
            { date: '2026-01-01T00:00:00Z', rating: 1500 },
            { date: 'not a date', rating: 9999 },
            { date: '2026-07-02T00:00:00Z', rating: 1620 },
            { date: '2026-08-01T00:00:00Z', rating: null },
        ]);
        expect(trend.map((point) => point.rating)).toEqual([1500, 1620, 1700]);
        expect(trend[0].at).toBe(0);
        expect(trend[2].at).toBe(1);
        expect(trend[1].at).toBeGreaterThan(0.45);
        expect(trend[1].at).toBeLessThan(0.55);

        const long = ratingTrend(
            Array.from({ length: 400 }, (_, day) => ({
                date: new Date(Date.UTC(2026, 0, 1) + day * 3600_000 * 20).toISOString(),
                rating: 1500 + day,
            })),
        );
        expect(long.length).toBeLessThanOrEqual(60);
        expect(long[0].rating).toBe(1500);
        expect(long[long.length - 1].rating).toBe(1899);
    });

    it('titles the member from the style table', () => {
        expect(memberStyle(tacticianAt35)).toEqual({ id: 'tactician', percent: 35 });
        expect(memberStyle(tacticianJustUnder35)).toEqual({ id: 'allRounder', percent: 34 });
        expect(memberStyle(welcomeYear)).toBeNull();
        expect(dataSlideIds(welcomeYear)).not.toContain('style');
        expect(slide(allRounderYear, 'style')).toMatchObject({
            styleId: 'allRounder',
            title: 'The All-Rounder',
            percent: 20,
            line: 'No single area took more than 20% of your training',
        });
        expect(slide(allRounderYear, 'style', 'visitor').line).toBe(
            "No single area took more than 20% of Ada Lovelace's training",
        );
        expect(memberStyle(tacticianAt35, false)).toBeNull();

        const unknown: YearReviewCardSource = {
            total: {
                minutesSpent: {
                    total: { value: 1000 },
                    byCategory: { Sparring: 800 },
                },
            },
        };
        expect(memberStyle(unknown)).toBeNull();
        expect(slide(unknown, 'focus').categoryKey).toBe('Sparring');

        const noTotal: YearReviewCardSource = {
            total: { minutesSpent: { byCategory: { Tactics: 800, Graduation: 200 } } },
        };
        expect(dataSlideIds(noTotal)).not.toContain('focus');
        expect(memberStyle(noTotal)).toBeNull();
    });

    it('keeps each style line next to its title', () => {
        expect(englishStyleLine('endgame', 40, 'Ada', 'owner')).toBe(
            '40% of your training was endgames',
        );
        expect(englishStyleLine('analyst', 40, 'Ada', 'owner')).toBe(
            '40% of your training was playing and analyzing your games',
        );
        expect(englishStyleLine('analyst', 40, 'Ada', 'visitor')).toBe(
            "40% of Ada's training was playing and analyzing Ada's games",
        );
        expect(englishStyleLine('strategist', 36, 'Ada', 'owner')).toBe(
            '36% of your training was middlegames and strategy',
        );
        expect(englishStyleLine('theoretician', 41, 'Ada', 'owner')).toBe(
            '41% of your training was openings',
        );
        expect(STYLE_COPY.endgame.title).toBe('The Endgame Grinder');
        expect(STYLE_COPY.analyst.title).toBe('The Analyst');
        expect(STYLE_COPY.strategist.title).toBe('The Strategist');
        expect(STYLE_COPY.theoretician.title).toBe('The Theoretician');
    });

    it('does not treat a zero total with a high percentile as a year of training', () => {
        expect(dataSlideIds(wireYear)).toEqual(['rating']);
        expect(hasWrapped(wireYear)).toBe(false);
        expect(slide(wireYear, 'rating').change).toBe('+117');
        expect(ids(wireYear)).not.toContain('time');
        expect(ids(wireYear)).not.toContain('points');
        expect(ids(wireYear)).not.toContain('games');
        expect(ids(wireYear)).not.toContain('graduations');
    });

    it('counts unpublished games in the results, so they add up to the total', () => {
        const review: YearReviewCardSource = {
            period: '2026',
            displayName: 'Ada',
            total: {
                games: {
                    total: { value: 119 },
                    win: { value: 5 },
                    draw: { value: 0 },
                    loss: { value: 1 },
                    analysis: { value: 0 },
                    winHidden: 28,
                    drawHidden: 57,
                    lossHidden: 28,
                    analysisHidden: 0,
                },
            },
        };
        const games = slide(review, 'games');
        expect(games.stats.map((stat) => [stat.id, stat.count])).toEqual([
            ['win', 33],
            ['draw', 57],
            ['loss', 29],
        ]);
        expect(games.stats.reduce((sum, stat) => sum + stat.count, 0)).toBe(games.count);
    });

    it('omits a game result that is not above zero', () => {
        const review: YearReviewCardSource = {
            period: '2026',
            displayName: 'Ada',
            total: {
                games: {
                    total: { value: 4 },
                    win: { value: 4 },
                    draw: { value: 0 },
                    loss: { value: 0 },
                    analysis: { value: 0 },
                },
            },
        };
        expect(slide(review, 'games').stats.map((stat) => stat.id)).toEqual(['win']);
    });
});
