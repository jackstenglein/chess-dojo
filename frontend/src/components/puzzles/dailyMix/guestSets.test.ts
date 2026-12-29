import {
    AnswerDailyMixRequest,
    CheckDailyMixRequest,
    DailyMixRecord,
    DailyMixSet,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { AxiosError, AxiosResponse } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    getGuestAnswers,
    guestStreakDays,
    hasGuestSets,
    hasListableName,
    keepGuestSets,
    listGuestResults,
    setGuestAnswers,
    setGuestName,
    unlistedGuestSets,
} from './guestSets';

const { answerDailyMix, checkDailyMix } = vi.hoisted(() => ({
    answerDailyMix: vi.fn(),
    checkDailyMix: vi.fn(),
}));
vi.mock('@/api/dojoDrillsApi', () => ({ answerDailyMix, checkDailyMix }));

const SET = { date: '2026-12-28', level: 'easy' } as const;
const MOVES = ['a2a3', 'b2b3', 'c2c3', 'd2d3', 'e2e3', 'f2f3', 'g2g3', 'h2h3'];
const answersOf = (moves: string[]) => moves.map((move) => ({ move, ms: 1000, correct: true }));
const play = (set: { date: string; level: 'easy' | 'medium' | 'hard' }, moves = MOVES) =>
    setGuestAnswers({ ...set, puzzles: [], answers: answersOf(moves) } satisfies DailyMixSet);

/** What the account has, by set. As on the server, only the next answer of a set is saved. */
let account: Record<string, string[]>;
beforeEach(() => {
    localStorage.clear();
    account = {};
    answerDailyMix.mockReset();
    answerDailyMix.mockImplementation(({ date, level, index, move }: AnswerDailyMixRequest) => {
        const moves = (account[`${date} ${level}`] ??= []);
        if (moves.length === index) moves.push(move);
        return Promise.resolve({ data: { answers: answersOf(moves) } });
    });
});

it('saves the sets to the account, and only once', async () => {
    play(SET);
    play({ date: '2026-12-27', level: 'hard' }, MOVES.slice(0, 3));
    await Promise.all([keepGuestSets(), keepGuestSets()]);
    expect(account).toEqual({ '2026-12-28 easy': MOVES, '2026-12-27 hard': MOVES.slice(0, 3) });
    expect(answerDailyMix).toHaveBeenCalledTimes(11);
    expect(answerDailyMix.mock.calls[0][0]).toHaveProperty('timezone');
    expect(hasGuestSets()).toBe(false);
});

it('leaves a set alone that the member has already played', async () => {
    account['2026-12-28 easy'] = ['h2h4', 'g2g4'];
    play(SET);
    await keepGuestSets();
    expect(account['2026-12-28 easy']).toEqual(['h2h4', 'g2g4']);
    expect(hasGuestSets()).toBe(false);
});

it('goes on where it was interrupted', async () => {
    play(SET);
    const save = answerDailyMix.getMockImplementation();
    answerDailyMix.mockImplementation((request: AnswerDailyMixRequest) =>
        request.index === 4 ? Promise.reject(new Error('offline')) : (save?.(request) as unknown),
    );
    await expect(keepGuestSets()).rejects.toThrow('offline');
    expect(getGuestAnswers(SET)).toHaveLength(8);
    if (save) answerDailyMix.mockImplementation(save);
    await keepGuestSets();
    expect(account['2026-12-28 easy']).toEqual(MOVES);
});

it('forgets answers that the server can never take, and saves the rest', async () => {
    play({ date: '2026-12-27', level: 'easy' });
    play(SET);
    answerDailyMix.mockRejectedValueOnce(
        new AxiosError('', '', undefined, undefined, { status: 400 } as AxiosResponse),
    );
    await keepGuestSets();
    expect(account).toEqual({ '2026-12-28 easy': MOVES });
    expect(hasGuestSets()).toBe(false);
});

it('knows which days a visitor can still keep', () => {
    const record = (date: string, answered = 8): DailyMixRecord => ({
        date,
        level: 'easy',
        answered,
        correct: 4,
        ms: 1000,
    });
    const records = [record('2026-12-27'), record('2026-12-28'), record('2026-12-29', 5)];
    expect(guestStreakDays([...records, record('2026-12-28')], '2027-01-02')).toEqual([
        '2026-12-27',
        '2026-12-28',
    ]);
    expect(guestStreakDays(records, '2027-01-03')).toEqual([]);
    expect(guestStreakDays([record('2027-01-05')], '2027-01-05')).toEqual(['2027-01-05']);
    expect(guestStreakDays([record('2027-01-05')], '2027-01-06')).toEqual([]);
});

describe('earlier results of a visitor', () => {
    const OLD = { date: '2026-12-27', level: 'hard' } as const;
    beforeEach(() => {
        sessionStorage.clear();
        checkDailyMix.mockReset();
        // As on the server, a set is only listed under a name.
        checkDailyMix.mockImplementation(({ visitor }: CheckDailyMixRequest) =>
            Promise.resolve({ data: { review: visitor ? { visitor: 'visitor-1' } : {} } }),
        );
        play(SET);
        play(OLD);
        play({ date: '2026-12-28', level: 'medium' }, MOVES.slice(0, 5));
    });

    it('go on the leaderboard once, under one id, and only if finished', async () => {
        setGuestName('CastleQueenside');
        await Promise.all([listGuestResults(), listGuestResults()]);
        await listGuestResults();
        const sent = checkDailyMix.mock.calls.map(([request]) => request as CheckDailyMixRequest);
        expect(sent.map(({ date, level }) => ({ date, level }))).toEqual([OLD, SET]);
        expect(sent[0].visitor?.name).toBe('CastleQueenside');
        expect(sent[0].visitor?.id).toBe(sent[1].visitor?.id);
        expect(unlistedGuestSets()).toEqual([]);
        // They still move to the account when the visitor signs up.
        expect(getGuestAnswers(SET)).toHaveLength(8);
    });

    it('wait for a name', async () => {
        await listGuestResults();
        expect(unlistedGuestSets()).toEqual([OLD, SET]);
    });

    it('are sent again next time if one fails, without holding up the others', async () => {
        setGuestName('CastleQueenside');
        checkDailyMix.mockRejectedValueOnce(new Error('offline'));
        await listGuestResults();
        expect(unlistedGuestSets()).toEqual([OLD]);
    });

    it('take the name that is still open in the tab', () => {
        sessionStorage.setItem('daily-mix-guest-name', 'NightOwl');
        expect(hasListableName()).toBe(true);
    });
});
