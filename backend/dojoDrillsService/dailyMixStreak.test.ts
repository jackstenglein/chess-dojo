import { ConditionalCheckFailedException, UpdateItemCommand } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { APIGatewayProxyEventV2, Context } from 'aws-lambda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    buildHistory,
    buildLeaderboards,
    drawSets,
    StoredAnswer,
    StoredEntry,
} from './dailyMixCore';

const { send, logActivity, tableGet, tableQuery } = vi.hoisted(() => ({
    send: vi.fn(),
    logActivity: vi.fn(),
    tableGet: vi.fn(),
    tableQuery: vi.fn(),
}));
vi.mock('../directoryService/database', () => ({
    dynamo: { send },
    getUser: () => Promise.resolve({ username: 'a', displayName: 'A', dojoCohort: '1500-1600' }),
}));
vi.mock('./dailyMixActivity', () => ({ logActivity }));
vi.mock('./dailyMixTable', async (original) => ({
    ...(await original<typeof import('./dailyMixTable')>()),
    get: tableGet,
    query: tableQuery,
}));

import { answerHandler } from './dailyMix';

const SETS = drawSets(new Set());
const answers = (count: number): StoredAnswer[] =>
    Array.from({ length: count }, (_, i) => ({
        move: 'e2e4',
        correct: false,
        ms: 1000,
        kind: SETS.easy[i].kind,
    }));

function entry(date: string, level: StoredEntry['level'], more: Partial<StoredEntry>): StoredEntry {
    const member = { username: 'a', displayName: 'A', cohort: '1500-1600' };
    return { ...member, date, level, answers: answers(8), ...more };
}

describe('answerHandler', () => {
    const answer = (index: number, more: object = {}) => {
        const body = { date: '2026-12-29', level: 'easy', index, ms: 1000, ...more };
        const event = {
            body: JSON.stringify({ move: SETS.easy[index].moves[0], ...body }),
            requestContext: { authorizer: { jwt: { claims: { 'cognito:username': 'a' } } } },
        };
        return answerHandler(event as unknown as APIGatewayProxyEventV2, {} as Context, () => null);
    };
    /** Lets the member have given some answers already. */
    const answered = (count: number) =>
        tableGet.mockImplementation((key: { pk: { S: string } }) =>
            Promise.resolve(
                key.pk.S === 'SETS' ? { sets: SETS } : count && { answers: answers(count) },
            ),
        );
    const saved = () => {
        const { input } = send.mock.calls[0][0] as UpdateItemCommand;
        return {
            expression: input.UpdateExpression,
            values: unmarshall(input.ExpressionAttributeValues ?? {}),
        };
    };

    beforeEach(() => {
        vi.useFakeTimers({ now: new Date('2026-12-29T18:00:00Z'), toFake: ['Date'] });
        send.mockResolvedValue({});
        tableQuery.mockResolvedValue([]);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.resetAllMocks();
    });

    it('saves when and where the set was finished, by the clock of the server', async () => {
        answered(7);
        await answer(7, { timezone: 'Asia/Tokyo', finishedAt: '2020-01-01T00:00:00Z' });
        const { expression, values } = saved();
        expect(expression).toContain('finishedAt = :now, #timezone = :timezone');
        expect(values).toMatchObject({
            ':now': '2026-12-29T18:00:00.000Z',
            ':timezone': 'Asia/Tokyo',
        });
    });

    it('does not finish a set before its last answer', async () => {
        answered(3);
        await answer(3, { timezone: 'Asia/Tokyo' });
        expect(saved().expression).not.toContain('finishedAt');
        expect(saved().values).not.toHaveProperty(':timezone');
    });

    it('finishes a set when its time is up', async () => {
        answered(3);
        await answer(3, { move: '', timezone: 'Asia/Tokyo' });
        expect(saved().expression).toContain('finishedAt = :now');
        expect(saved().values[':answer']).toHaveLength(5);
    });

    it('still takes answers without a time zone, from a page that was open before', async () => {
        answered(7);
        await answer(7);
        expect(saved().expression).toContain('finishedAt = :now');
        expect(saved().expression).not.toContain('timezone');
    });

    it('changes nothing when a finished set is sent again', async () => {
        answered(8);
        send.mockRejectedValue(new ConditionalCheckFailedException({ message: '', $metadata: {} }));
        expect(await answer(7, { timezone: 'Asia/Tokyo' })).toMatchObject({ statusCode: 200 });
        expect(send).toHaveBeenCalledTimes(1);
        expect(logActivity).not.toHaveBeenCalled();
    });
});

describe('buildHistory', () => {
    const timezone = 'America/New_York';

    it('counts days for the streak, whatever the level or score', () => {
        const history = buildHistory([
            entry('2026-12-29', 'easy', { timezone, finishedAt: '2026-12-29T15:00:00Z' }),
            entry('2026-12-29', 'hard', { timezone, finishedAt: '2026-12-29T16:00:00Z' }),
            entry('2026-12-30', 'medium', { timezone, finishedAt: '2026-12-30T16:00:00Z' }),
        ]);
        expect(history.streakDays).toEqual(['2026-12-29', '2026-12-30']);
    });

    it('counts a late set for the lifetime scores only', () => {
        const history = buildHistory([
            entry('2027-01-02', 'easy', { timezone, finishedAt: '2027-01-03T15:00:00Z' }),
        ]);
        expect(history.streakDays).toEqual([]);
        expect(history.lifetime.sets).toBe(1);
        expect(history.sets).toHaveLength(1);
    });

    it('does not count unfinished sets', () => {
        const history = buildHistory([
            entry('2026-12-29', 'easy', { answers: answers(7), updatedAt: '2026-12-29T15:00:00Z' }),
        ]);
        expect(history.streakDays).toEqual([]);
    });

    it('counts the sets that were finished before there were streaks', () => {
        const history = buildHistory([
            entry('2026-12-28', 'easy', { updatedAt: '2026-12-28T15:00:00Z' }),
            entry('2026-12-27', 'easy', { updatedAt: '2026-12-28T16:00:00Z' }),
        ]);
        expect(history.streakDays).toEqual(['2026-12-27', '2026-12-28']);
    });
});

describe('buildLeaderboards', () => {
    const timezone = 'America/New_York';
    const { leaders, sets } = buildLeaderboards(
        [
            entry('2026-12-28', 'easy', { timezone, finishedAt: '2027-01-05T02:00:00Z' }),
            entry('2026-12-28', 'medium', { updatedAt: '2026-12-28T15:00:00Z' }),
            entry('2026-12-28', 'hard', { timezone, finishedAt: '2026-12-29T15:00:00Z' }),
        ],
        SETS,
    );

    it('says which day a set was finished where the member was', () => {
        expect(sets.easy[0].finished).toBe('2027-01-04');
        expect(sets.hard[0].finished).toBe('2026-12-29');
    });

    it('has the exact time if the time zone is unknown', () => {
        expect(sets.medium[0].finished).toBe('2026-12-28T15:00:00Z');
    });

    it('goes by the last of the three sets overall, late ones included', () => {
        expect(leaders).toHaveLength(1);
        expect(leaders[0].finished).toBe('2027-01-04');
    });
});
