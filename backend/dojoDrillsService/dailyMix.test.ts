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
    calibrate,
    drawSets,
    judge,
    rank,
    StoredAnswer,
    StoredEntry,
    StoredPuzzle,
    viewSet,
} from './dailyMixCore';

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

    it('gives the same score the same rating, and puts the faster one first', () => {
        expect(leaders[0].rating).toBe(leaders[1].rating);
    });

    it('has a list for each set', () => {
        expect(sets.easy.map((l) => l.username)).toEqual(['one', 'a', 'b']);
        expect(sets.medium.map((l) => l.username)).toEqual(['b', 'a']);
        expect(sets.hard.map((l) => l.username)).toEqual(['b', 'a']);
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
    expect(view.review?.results[0].rating).toBe(dailyMixPerformance(ratings, 5));
});

it('never rates a better score lower', () => {
    const day = Object.values(SETS).flatMap((set) => set.map((p) => p.rating));
    for (let right = 1; right <= day.length; right++) {
        expect(dailyMixPerformance(day, right)).toBeGreaterThan(
            dailyMixPerformance(day, right - 1),
        );
    }
});

it('ranks by score, then time, and leaves out unfinished sets', () => {
    const list = [entry('slow', 6, 2000), entry('part', 7, 10, 7), entry('fast', 6, 1000)];
    const results = rank([...list, entry('best', 7, 9000)], SETS.easy);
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
