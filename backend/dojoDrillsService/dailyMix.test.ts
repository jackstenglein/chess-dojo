import { Chess } from '@jackstenglein/chess';
import {
    DAILY_MIX_LEVELS,
    dailyMixDates,
    dailyMixPerformance,
    dailyMixPoints,
    isDailyMixDate,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { describe, expect, it } from 'vitest';
import {
    applyLimit,
    buildHistory,
    buildLeaderboards,
    buildLifetime,
    calibrate,
    DayResults,
    dayResults,
    drawSets,
    judge,
    performanceScale,
    playedIn,
    rank,
    rateKinds,
    ratingsUpdatedAt,
    StoredAnswer,
    StoredEntry,
    StoredPuzzle,
    viewSet,
} from './dailyMixCore';
import games from './dailyMixGames.json';
import pool from './dailyMixPool.json';

const SETS = drawSets(new Set());

function entry(username: string, right: number, ms: number, answered = 8): StoredEntry {
    const answers: StoredAnswer[] = Array.from({ length: answered }, (_, i) => ({
        move: 'e2e4',
        correct: i < right,
        ms,
        kind: i % 2 ? 'positional' : 'tactical',
    }));
    return {
        username,
        displayName: username.toUpperCase(),
        cohort: '1500-1600',
        date: '2026-12-27',
        level: 'easy',
        answers,
    };
}

describe('drawSets', () => {
    it('has 4 tactical and 4 positional puzzles in every set', () => {
        for (const level of DAILY_MIX_LEVELS) {
            const kinds = SETS[level].map((p) => p.kind).sort();
            expect(kinds).toEqual([...Array(4).fill('positional'), ...Array(4).fill('tactical')]);
        }
    });

    it('mixes the kinds', () => {
        const orders = Array.from({ length: 20 }, () =>
            drawSets(new Set())
                .easy.map((p) => p.kind[0])
                .join(''),
        );
        expect(new Set(orders).size).toBeGreaterThan(5);
    });

    it('does not use a puzzle twice in half a year', () => {
        const used = new Set<string>();
        for (let day = 0; day < 180; day++) {
            const ids = Object.values(drawSets(used)).flatMap((s) => s.map((p) => p.id));
            expect(ids.filter((id) => used.has(id))).toEqual([]);
            ids.forEach((id) => used.add(id));
        }
    });

    it('gets harder from set to set', () => {
        const ratings = DAILY_MIX_LEVELS.map((l) => SETS[l].map((p) => p.rating));
        expect(Math.max(...ratings[0])).toBeLessThan(1400);
        expect(Math.min(...ratings[1])).toBeGreaterThanOrEqual(1400);
        expect(Math.max(...ratings[1])).toBeLessThan(2000);
        expect(Math.min(...ratings[2])).toBeGreaterThanOrEqual(2000);
    });
});

describe('applyLimit', () => {
    const at = (ms: number, move = 'e2e4'): StoredAnswer => ({
        move,
        correct: Boolean(move),
        ms,
        kind: 'tactical',
    });

    it('leaves a set on the clock alone', () => {
        const answers = [at(60_000), at(569_999)];
        expect(applyLimit(answers, SETS.easy)).toEqual(answers);
    });

    it('adds 30 seconds after every answer, right or wrong', () => {
        const wrong = { ...at(60_000), correct: false };
        // 10:00 - 1:00 + 0:30 - 1:00 + 0:30 = 9:00
        expect(applyLimit([at(60_000), wrong, at(539_999)], SETS.easy)).toHaveLength(3);
        expect(applyLimit([at(60_000), wrong, at(540_000)], SETS.easy)).toHaveLength(8);
    });

    it('cuts the answer that runs out of time, and ends the set', () => {
        const out = applyLimit([at(60_000), at(700_000)], SETS.easy);
        expect(out).toHaveLength(8);
        expect(out.map((a) => a.ms)).toEqual([60_000, 570_000, 0, 0, 0, 0, 0, 0]);
        expect(out.map((a) => a.kind).slice(2)).toEqual(SETS.easy.map((p) => p.kind).slice(2));
    });

    it('ends the set when the player sends no move', () => {
        const out = applyLimit([at(60_000), at(1000, '')], SETS.easy);
        expect(out).toHaveLength(8);
        expect(out.filter((a) => a.correct)).toHaveLength(1);
    });
});

describe('judge', () => {
    const puzzle = (fen: string, move: string) => ({ fen, moves: [move] }) as StoredPuzzle;
    const backRank = puzzle('6k1/5ppp/8/8/8/8/8/RQ4K1 w - - 0 1', 'a1a8');

    it('takes the best move, and any other mate', () => {
        expect(judge(backRank, 'a1a8')).toBe(true);
        expect(judge(backRank, 'b1b8')).toBe(true);
        expect(judge(backRank, 'b1b7')).toBe(false);
    });
    it('counts no move as wrong', () => {
        expect(judge(backRank, '')).toBe(false);
    });
    it('knows an illegal move', () => {
        expect(judge(backRank, 'a1b8')).toBeNull();
    });
    it('knows promotions', () => {
        const promotion = puzzle('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1', 'e7e8n');
        expect(judge(promotion, 'e7e8n')).toBe(true);
        expect(judge(promotion, 'e7e8q')).toBe(false);
    });
    it('finds the solution of every drawn puzzle right', () => {
        for (const p of Object.values(SETS).flat()) expect(judge(p, p.moves[0])).toBe(true);
    });
});

describe('viewSet', () => {
    const set = { date: '2026-12-27', level: 'easy' } as const;

    it('gives nothing away before the set is finished', () => {
        const view = viewSet(set, SETS.easy, entry('a', 3, 1000, 7), [entry('b', 8, 1000)]);
        expect(view.review).toBeUndefined();
        expect(view.puzzles[0]).toEqual({ fen: SETS.easy[0].fen, last: SETS.easy[0].last });
        expect(JSON.stringify(view)).not.toContain('tactical');
        expect(JSON.stringify(view)).not.toContain(SETS.easy[0].id);
    });

    it('shows the solutions and everyone once it is finished', () => {
        const old = entry('a', 0, 1000, 7);
        const view = viewSet(set, SETS.easy, entry('a', 3, 1000), [old, entry('b', 8, 1000)]);
        expect(view.review?.solutions[0].moves).toEqual(SETS.easy[0].moves);
        expect(view.review?.solutions[0].id).toBe(SETS.easy[0].id);
        expect(view.review?.results.map((r) => [r.username, r.correct])).toEqual([
            ['b', 8],
            ['a', 3],
        ]);
    });
});

it('shows a visitor the solutions, but does not list them', () => {
    const { answers } = entry('', 3, 1000);
    const set = { date: '2026-12-27', level: 'easy' } as const;
    const view = viewSet(set, SETS.easy, { answers }, [entry('b', 8, 1000)]);
    expect(view.review?.solutions).toHaveLength(8);
    expect(view.review?.results.map((r) => r.username)).toEqual(['b']);
    expect(viewSet(set, SETS.easy, { answers: answers.slice(1) }).review).toBeUndefined();
});

it('gives points for right answers, and more for fast ones', () => {
    expect(dailyMixPoints({ correct: false, ms: 0 }, 'easy')).toBe(0);
    expect(dailyMixPoints({ correct: true, ms: 0 }, 'easy')).toBe(125);
    expect(dailyMixPoints({ correct: true, ms: 15_000 }, 'easy')).toBe(113);
    expect(dailyMixPoints({ correct: true, ms: 15_000 }, 'hard')).toBe(122);
    expect(dailyMixPoints({ correct: true, ms: 600_000 }, 'hard')).toBe(100);
});

describe('leaderboards', () => {
    const at = (level: 'easy' | 'medium' | 'hard', ...args: Parameters<typeof entry>) => ({
        ...entry(...args),
        level,
    });
    const { leaders, sets } = buildLeaderboards(
        [
            at('easy', 'a', 7, 30_000),
            at('medium', 'a', 6, 30_000),
            at('hard', 'a', 5, 30_000),
            at('easy', 'b', 6, 20_000),
            at('medium', 'b', 6, 20_000),
            at('hard', 'b', 6, 20_000),
            at('easy', 'one', 8, 10_000),
            at('easy', 'part', 7, 10, 7),
        ],
        SETS,
    );

    it('lists those who finished all three sets, with everything added up', () => {
        expect(leaders.map((l) => [l.username, l.correct, l.total, l.ms])).toEqual([
            ['b', 18, 24, 480_000],
            ['a', 18, 24, 720_000],
        ]);
    });

    it('takes the average rating of the three sets', () => {
        for (const leader of leaders) {
            const ratings = Object.values(sets).map(
                (list) => list.find((l) => l.username === leader.username)?.rating ?? 0,
            );
            expect(leader.rating).toBe(Math.round(ratings.reduce((a, b) => a + b) / 3));
        }
    });

    it('has a list for each set', () => {
        expect(sets.easy.map((l) => l.username)).toEqual(['one', 'a', 'b']);
        expect(sets.medium.map((l) => l.username)).toEqual(['b', 'a']);
        expect(sets.hard.map((l) => l.username)).toEqual(['b', 'a']);
    });

    it('lists visitors, without moving the ratings of members', () => {
        const members = [at('easy', 'a', 7, 30_000), at('easy', 'b', 4, 20_000)];
        const visitor = { ...at('easy', 'v', 8, 1000), cohort: '', visitor: true };
        const before = buildLeaderboards(members, SETS).sets.easy;
        const after = buildLeaderboards([...members, visitor], SETS).sets.easy;
        expect(after[0]).toMatchObject({ username: 'v', visitor: true });
        expect(after.slice(1)).toEqual(before);
        expect(before.some((l) => 'visitor' in l)).toBe(false);
    });

    it('tells visitors who they are in the results', () => {
        const visitor = { ...at('easy', 'v', 8, 1000), cohort: '', visitor: true };
        const { review } = viewSet(visitor, SETS.easy, visitor, [at('easy', 'a', 7, 30_000)]);
        expect(review?.visitor).toBe('v');
        expect(review?.results.map((r) => r.username)).toEqual(['v', 'a']);
    });
});

it('rates a performance as FIDE does', () => {
    const puzzles = [1400, 1500, 1600, 1500];
    expect(dailyMixPerformance(puzzles, 2)).toBe(1500);
    expect(dailyMixPerformance(puzzles, 3)).toBe(1693);
    expect(dailyMixPerformance(puzzles, 4)).toBe(2300);
    expect(dailyMixPerformance(puzzles, 0)).toBe(700);
});

describe('calibrate', () => {
    const puzzles = SETS.medium.map((p) => ({ ...p, rating: 1700 }));
    const ratingAfter = (count: number, right: number, cohort: string) =>
        calibrate(
            puzzles,
            Array.from({ length: count }, (_, i) => ({ ...entry(`u${i}`, right, 1000), cohort })),
        )[0].rating;

    it('keeps the starting rating until members have finished the set', () => {
        expect(ratingAfter(0, 0, '1700-1800')).toBe(1700);
        expect(calibrate(puzzles, [entry('a', 3, 1000, 7)])[0].rating).toBe(1700);
    });
    it('goes up if strong members miss it, and further with more of them', () => {
        const one = ratingAfter(1, 0, '2300-2400');
        expect(one).toBeGreaterThan(1700);
        expect(ratingAfter(20, 0, '2300-2400')).toBeGreaterThan(one);
    });
    it('goes down if weaker members solve it', () => {
        expect(ratingAfter(5, 8, '1000-1100')).toBeLessThan(1700);
    });
    it('comes close to the members who solve it half the time', () => {
        const half = Array.from({ length: 200 }, (_, i) => ({
            ...entry(`u${i}`, i % 2 ? 8 : 0, 1000),
            cohort: '1200-1300',
        }));
        const { rating } = calibrate(puzzles, half)[0];
        expect(rating).toBeGreaterThan(1245);
        expect(rating).toBeLessThan(1290);
    });
    it('leaves out members without a cohort, and puzzles they ran out of time for', () => {
        expect(ratingAfter(5, 0, '')).toBe(1700);
        const late = entry('a', 0, 1000);
        late.answers = late.answers.map((a) => ({ ...a, move: '' }));
        expect(calibrate(puzzles, [late])[0].rating).toBe(1700);
    });
});

it('rates the results by how members did on the puzzles', () => {
    const everyone = [entry('b', 0, 1000), entry('c', 0, 1000)];
    const view = viewSet(
        { date: '2026-12-27', level: 'easy' },
        SETS.easy,
        entry('a', 5, 1000),
        everyone,
    );
    const ratings = view.review?.solutions.map((s) => s.rating) ?? [];
    expect(ratings[7]).toBeGreaterThan(SETS.easy[7].rating);
    expect(view.review?.results[0].rating).toBe(view.review?.rating);
});

describe('performanceScale', () => {
    const puzzles = SETS.easy.map((p) => ({ ...p, rating: 1100 }));
    const MINUTE = 60_000;
    const result = (right: number, minutes: number) => entry('x', right, (minutes * MINUTE) / 8);
    const members = (count: number, cohort: string, right: number, minutes: number) =>
        Array.from({ length: count }, () => ({ ...result(right, minutes), cohort }));

    it('starts with the FIDE rating at the usual time, and more for a faster set', () => {
        const rate = performanceScale(puzzles, [], 'easy');
        expect(rate(result(5, 4))).toBe(dailyMixPerformance(Array(8).fill(1100), 5));
        expect(rate(result(5, 1))).toBeGreaterThan(rate(result(5, 4)));
        expect(rate(result(5, 10))).toBeLessThan(rate(result(5, 4)));
        expect(rate(result(8, 0.1))).toBeGreaterThan(2300);
    });
    it('does not reward fast guesses that are wrong', () => {
        const rate = performanceScale(puzzles, [], 'easy');
        expect(rate(result(0, 0.1))).toBe(rate(result(0, 4)));
        expect(rate(result(1, 0.1))).toBeLessThan(rate(result(5, 4)));
    });
    it('comes to the rating of the members who get such a result', () => {
        const few = performanceScale(puzzles, members(3, '2300-2400', 5, 4), 'easy');
        const many = performanceScale(puzzles, members(100, '2300-2400', 5, 4), 'easy');
        expect(few(result(5, 4))).toBeGreaterThan(1500);
        expect(few(result(5, 4))).toBeLessThan(many(result(5, 4)));
        expect(Math.abs(many(result(5, 4)) - 2350)).toBeLessThan(60);
    });
    it('tells groups of members apart', () => {
        const both = [...members(60, '2300-2400', 7, 2), ...members(60, '1300-1400', 4, 5)];
        const rate = performanceScale(puzzles, both, 'easy');
        expect(Math.abs(rate(result(7, 2)) - 2350)).toBeLessThan(100);
        expect(Math.abs(rate(result(4, 5)) - 1350)).toBeLessThan(100);
    });
    it('never rates a slower set with a better score lower, whoever played', () => {
        const odd = [...members(40, '2300-2400', 2, 1), ...members(40, '900-1000', 7, 12)];
        for (const list of [[], odd]) {
            for (const size of [4, 8]) {
                const half = puzzles.slice(0, size);
                const cut = (e: StoredEntry) => ({ ...e, answers: e.answers.slice(0, size) });
                const rate = performanceScale(half, list.map(cut), 'easy');
                for (let right = 1; right <= size; right++) {
                    expect(rate(cut(result(right, 14)))).toBeGreaterThan(
                        rate(cut(result(right - 1, 0.01))),
                    );
                }
            }
        }
    });
    it('never rates a better score or a faster set lower, whoever played', () => {
        const odd = [...members(40, '2300-2400', 2, 6), ...members(40, '900-1000', 7, 3)];
        for (const list of [[], odd]) {
            const rate = performanceScale(calibrate(puzzles, list), list, 'easy');
            for (let right = 1; right <= 8; right++) {
                for (const minutes of [0.05, 0.5, 1, 2, 4, 8, 13]) {
                    const rating = rate(result(right, minutes));
                    expect(rating).toBeGreaterThan(rate(result(right - 1, minutes)));
                    expect(rating).toBeGreaterThanOrEqual(rate(result(right, minutes * 1.3)));
                }
            }
        }
    });
});

it('ranks by performance, and leaves out unfinished sets', () => {
    const list = [entry('slow', 6, 40_000), entry('part', 7, 10, 7), entry('fast', 6, 20_000)];
    const all = [...list, entry('best', 7, 20_000)];
    const results = rank(all, performanceScale(SETS.easy, all, 'easy'));
    expect(results.map((r) => r.username)).toEqual(['best', 'fast', 'slow']);
});

it('adds up lifetime scores over finished sets', () => {
    const history = buildHistory([entry('a', 3, 1000), entry('a', 5, 2000), entry('a', 2, 10, 4)]);
    expect(history.lifetime).toEqual({
        tactical: { correct: 5, total: 8 },
        positional: { correct: 3, total: 8 },
        sets: 2,
        ms: 24_000,
    });
    expect(history.sets).toHaveLength(3);
    expect(history.sets[2]).toMatchObject({ answered: 4, correct: 2, ms: 40 });
});

it('averages the ratings of the halves', () => {
    const { lifetime } = buildHistory(
        [entry('a', 3, 1000), entry('a', 5, 2000)],
        [
            { tactical: 1800, positional: 1500 },
            { tactical: 1901, positional: 1300 },
        ],
    );
    expect(lifetime.tactical).toEqual({ correct: 5, total: 8, rating: 1851 });
    expect(lifetime.positional).toEqual({ correct: 3, total: 8, rating: 1400 });
});

describe('rateKinds', () => {
    const puzzles = SETS.easy;
    /** An entry that solves the given number of puzzles of each kind. */
    const halves = (username: string, tactical: number, positional: number, ms = 30_000) => {
        const left = { tactical, positional };
        return {
            ...entry(username, 0, ms),
            answers: puzzles.map(({ kind }) => ({
                move: 'e2e4',
                correct: left[kind]-- > 0,
                ms,
                kind,
            })),
        };
    };
    const others = [halves('b', 2, 2), halves('c', 3, 1), halves('d', 1, 3)];

    it('rates the half that went better higher', () => {
        const strong = rateKinds(halves('a', 4, 1), puzzles, others);
        expect(strong.tactical).toBeGreaterThan(strong.positional);
        const other = rateKinds(halves('a', 1, 4), puzzles, others);
        expect(other.positional).toBeGreaterThan(other.tactical);
    });

    it('rates a half by its own puzzles only', () => {
        const [weak, strong] = [0, 4].map((n) => rateKinds(halves('a', 2, n), puzzles, others));
        expect(weak.tactical).toBe(strong.tactical);
        expect(weak.positional).toBeLessThan(strong.positional);
    });

    it('rates speed', () => {
        const [slow, fast] = [40_000, 10_000].map((ms) =>
            rateKinds(halves('a', 3, 3, ms), puzzles, others),
        );
        expect(fast.tactical).toBeGreaterThan(slow.tactical);
    });

    it('agrees with the rating of the whole set', () => {
        const mine = halves('a', 3, 3);
        const { tactical, positional } = rateKinds(mine, puzzles, others);
        const whole = viewSet(mine, puzzles, mine, others).review?.rating ?? 0;
        expect(Math.abs((tactical + positional) / 2 - whole)).toBeLessThan(100);
    });

    it('does not mind unfinished entries or an old copy of the member', () => {
        const mine = halves('a', 3, 2);
        const extra = [...others, entry('e', 2, 10, 3), halves('a', 0, 0)];
        expect(rateKinds(mine, puzzles, extra)).toEqual(rateKinds(mine, puzzles, others));
    });
});

describe('when ratings are updated', () => {
    const updatedAt = (now: string) =>
        ratingsUpdatedAt('2026-12-27', new Date(now)).toISOString().slice(0, 16);

    it('is every hour until the day is over everywhere', () => {
        expect(updatedAt('2026-12-27T15:42:10Z')).toBe('2026-12-27T15:00');
        expect(updatedAt('2026-12-28T11:59:59Z')).toBe('2026-12-28T11:00');
    });

    it('is once a day after that', () => {
        expect(updatedAt('2026-12-28T12:00:00Z')).toBe('2026-12-28T12:00');
        expect(updatedAt('2026-12-29T11:59:59Z')).toBe('2026-12-28T12:00');
        expect(updatedAt('2026-12-29T12:00:00Z')).toBe('2026-12-29T12:00');
    });

    it('never goes back', () => {
        const start = Date.parse('2026-12-27T00:00:00Z');
        const times = Array.from({ length: 400 }, (_, i) =>
            ratingsUpdatedAt('2026-12-27', new Date(start + i * 13 * 60_000)).getTime(),
        );
        expect(times).toEqual([...times].sort((a, b) => a - b));
    });

    const done = (username: string, right: number, finishedAt: string, cohort = '1500-1600') => ({
        ...entry(username, right, 20_000),
        cohort,
        finishedAt,
    });
    const early = done('early', 5, '2026-12-27T14:10:00Z');
    const late = Array.from({ length: 10 }, (_, i) =>
        done(`late${i}`, 5, '2026-12-27T15:10:00Z', '2300-2400'),
    );
    const ratingAt = (now: string, entries: StoredEntry[], username = 'early') =>
        buildLeaderboards(entries, SETS, new Date(now)).sets.easy.find(
            (l) => l.username === username,
        )?.rating ?? 0;

    it('does not move ratings before the next update', () => {
        const before = ratingAt('2026-12-27T15:05:00Z', [early]);
        expect(ratingAt('2026-12-27T15:50:00Z', [early, ...late])).toBe(before);
        expect(ratingAt('2026-12-27T16:00:00Z', [early, ...late])).toBeGreaterThan(before);
    });

    it('rates those who just finished right away, the same everywhere', () => {
        const now = new Date('2026-12-27T15:50:00Z');
        const all = [early, ...late];
        const mine = late[0];
        const listed = ratingAt(now.toISOString(), all, mine.username);
        expect(listed).toBeGreaterThan(0);
        const { review } = viewSet(mine, SETS.easy, mine, all, now);
        expect(review?.rating).toBe(listed);
        expect(rateKinds(mine, SETS.easy, all, now)).toEqual(
            rateKinds(mine, SETS.easy, [early], now),
        );
    });
});

describe('days', () => {
    it('opens a day once it has started anywhere', () => {
        const now = new Date('2026-12-27T09:59:00Z');
        expect(isDailyMixDate('2026-12-27', now)).toBe(true);
        expect(isDailyMixDate('2026-12-28', now)).toBe(false);
        expect(isDailyMixDate('2026-12-28', new Date('2026-12-27T10:00:00Z'))).toBe(true);
        expect(isDailyMixDate('2026-12-26', now)).toBe(false);
    });
    it('lists the days newest first', () => {
        expect(dailyMixDates('2026-12-29')).toEqual(['2026-12-29', '2026-12-28', '2026-12-27']);
        expect(dailyMixDates('2026-12-26')).toEqual([]);
        expect(dailyMixDates('2027-01-01')).toHaveLength(6);
    });
});

describe('buildLifetime', () => {
    const day = (...list: [string, number, number][]): DayResults =>
        list.map(([username, correct, rating]) => ({
            username,
            displayName: username,
            cohort: '',
            rating,
            points: 0,
            correct,
            ms: 1000,
        }));

    it('ranks by the average rating, not by the number of sets', () => {
        const few = ['few', 8, 2000] as [string, number, number];
        const many = ['many', 6, 1500] as [string, number, number];
        const leaders = buildLifetime([day(few, few, few), day(...Array(9).fill(many))]);
        expect(leaders.map((l) => [l.username, l.correct, l.total, l.rating])).toEqual([
            ['few', 24, 24, 2000],
            ['many', 54, 72, 1500],
        ]);
    });

    it('lists only those with enough sets, by their latest name', () => {
        const days = [day(['a', 8, 2000], ['b', 8, 2500]), day(['a', 8, 2000], ['b', 8, 2500])];
        const renamed = day(['a', 5, 1700]).map((r) => ({ ...r, displayName: 'New' }));
        const leaders = buildLifetime([...days, renamed]);
        expect(leaders).toHaveLength(1);
        expect(leaders[0]).toMatchObject({ displayName: 'New', correct: 21, rating: 1900 });
    });

    it('takes the ratings of the leaderboards', () => {
        const boards = buildLeaderboards([entry('a', 6, 20_000), entry('b', 3, 20_000)], SETS);
        const results = dayResults(boards);
        expect(results.map((r) => r.rating)).toEqual(boards.sets.easy.map((l) => l.rating));
    });
});

describe('the games of the puzzles', () => {
    const rows = Object.values(pool).flatMap((l) => [...l.tactical, ...l.positional]);
    const moves = new Map(rows.map((r) => [r[0] as string, (r[3] as string).split(' ')]));

    it('leave the solution where they say, by a legal move', () => {
        const positions = new Map(rows.map((r) => [r[0] as string, r[1] as string]));
        // A sample, as there are thousands.
        for (const id of Object.keys(games).filter((_, i) => i % 20 === 0)) {
            const line = moves.get(id) ?? [];
            const played = playedIn({ id, moves: line });
            expect(played?.game).toMatch(/^.+ – .+, .+ \d{4}$/);
            if (!played?.move) continue;
            expect(played.move).not.toBe(line[played.after]);
            const chess = new Chess({ fen: positions.get(id) });
            for (const uci of [...line.slice(0, played.after), played.move]) {
                expect(chess.move(uci)).not.toBeNull();
            }
        }
    });

    it('are shown with the solution', () => {
        const id = Object.keys(games)[0];
        const sets = SETS.easy.map((p, i) => (i ? p : { ...p, id, moves: moves.get(id) ?? [] }));
        const view = viewSet({ date: '2026-12-27', level: 'easy' }, sets, entry('a', 5, 1000));
        expect(view.review?.solutions[0].played?.game).toBe((games as never)[id][0]);
        expect(playedIn({ id: 'none', moves: [] })).toBeUndefined();
    });
});
