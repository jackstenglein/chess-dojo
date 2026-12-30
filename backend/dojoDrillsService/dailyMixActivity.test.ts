import {
    ConditionalCheckFailedException,
    GetItemCommand,
    PutItemCommand,
    UpdateItemCommand,
} from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { SubscriptionStatus, User } from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    DAILY_MIX_SIZE,
    DAILY_MIX_TASK_ID,
    DailyMixLevel,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dynamo } from '../directoryService/database';
import { logActivity, planOf, sessionNotes } from './dailyMixActivity';
import { StoredEntry } from './dailyMixCore';

const MINUTE = 60_000;
const START = new Date('2027-01-01T12:00:00Z').getTime();

const set = (level: DailyMixLevel, minutes: number, cohort = '1500-1600'): StoredEntry => ({
    username: 'ana',
    displayName: 'Ana',
    cohort,
    date: '2027-01-01',
    level,
    answers: Array.from({ length: DAILY_MIX_SIZE }, () => ({
        move: 'e2e4',
        correct: true,
        ms: (minutes * MINUTE) / DAILY_MIX_SIZE,
        kind: 'tactical',
    })),
});

/** Just enough of a database: the last session, the timeline, and the updates of the user. */
let session: GetItemCommand['input']['Key'] | undefined;
let timeline: Map<string, Record<string, unknown>>;
let user: User;

beforeEach(() => {
    session = undefined;
    timeline = new Map();
    user = {
        username: 'ana',
        displayName: 'Ana',
        progress: {},
        customTasks: [],
    } as unknown as User;
    vi.useFakeTimers();
    vi.spyOn(dynamo, 'send').mockImplementation((command: unknown) => {
        if (command instanceof GetItemCommand) return { Item: session };
        if (command instanceof PutItemCommand) {
            const { TableName, Item = {} } = command.input;
            if (TableName?.endsWith('-timeline')) timeline.set(Item.id.S ?? '', unmarshall(Item));
            else session = Item;
        }
        if (command instanceof UpdateItemCommand) {
            const { TableName, Key = {}, ExpressionAttributeValues = {} } = command.input;
            const values = unmarshall(ExpressionAttributeValues);
            if (TableName?.endsWith('-timeline')) {
                const entry = timeline.get(Key.id.S ?? '');
                if (!entry) {
                    throw new ConditionalCheckFailedException({ message: '', $metadata: {} });
                }
                entry.minutesSpent = values[':minutes'];
                entry.newCount = values[':count'];
                entry.notes = values[':notes'];
            } else {
                user = {
                    ...user,
                    progress: { ...user.progress, [DAILY_MIX_TASK_ID]: values[':progress'] },
                    customTasks: [...(user.customTasks ?? []), ...(values[':task'] ?? [])],
                };
            }
        }
        return {};
    });
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

const finish = async (at: number, entry: StoredEntry) => {
    vi.setSystemTime(START + at * MINUTE);
    await logActivity(user, entry);
};
const entries = () => [...timeline.values()];

describe('logActivity', () => {
    it('makes one entry of three sets in a row', async () => {
        await finish(5, set('easy', 5));
        await finish(16, set('medium', 10));
        await finish(30, set('hard', 13.5));
        expect(entries()).toHaveLength(1);
        expect(entries()[0]).toMatchObject({
            owner: 'ana',
            requirementCategory: 'Tactics',
            minutesSpent: 29,
            previousCount: 0,
            newCount: 29,
            notes: 'Solved the Daily Mix in 28:30',
        });
        expect(user.progress[DAILY_MIX_TASK_ID].minutesSpent).toEqual({ '1500-1600': 29 });
        expect(user.customTasks?.map((t) => t.name)).toEqual(['Daily Mix']);
    });

    it('makes a new entry more than 45 minutes after the first set was started', async () => {
        await finish(5, set('easy', 5));
        await finish(45, set('medium', 10));
        await finish(46, set('hard', 1));
        expect(entries().map((e) => [e.notes, e.minutesSpent, e.previousCount])).toEqual([
            ['Solved the Light and Medium Daily Mix in 15:00', 15, 0],
            ['Solved the Hard Daily Mix in 1:00', 1, 15],
        ]);
        expect(user.progress[DAILY_MIX_TASK_ID].counts).toEqual({ ALL_COHORTS: 16 });
        expect(user.customTasks).toHaveLength(1);
    });

    it('makes a new entry if the member deleted the last one', async () => {
        await finish(5, set('easy', 5));
        timeline.clear();
        await finish(10, set('hard', 4));
        expect(entries()[0].notes).toBe('Solved the Hard Daily Mix in 4:00');
        expect(user.progress[DAILY_MIX_TASK_ID].counts).toEqual({ ALL_COHORTS: 9 });
    });

    it('logs a very fast set as a minute, and nothing without a cohort', async () => {
        await finish(1, set('easy', 0.1));
        expect(entries()[0].minutesSpent).toBe(1);
        timeline.clear();
        await finish(100, set('hard', 5, ''));
        expect(entries()).toHaveLength(0);
    });
});

it('counts the sets if they are of several days', () => {
    const sets = [
        { date: '2027-01-01', level: 'easy' as const },
        { date: '2027-01-02', level: 'easy' as const },
    ];
    expect(sessionNotes({ sets, ms: 5000 })).toBe('Solved 2 Daily Mix sets in 0:05');
});

it('saves the plan of members who train on their own', () => {
    const bucket = { id: 'b', name: 'Calculation', taskIds: [DAILY_MIX_TASK_ID] };
    const plan = { id: 'p', owner: 'ana', name: '', createdAt: '', updatedAt: '' };
    const own = {
        activePlanId: 'p',
        customPlans: [{ ...plan, buckets: [bucket] }],
        subscriptionStatus: SubscriptionStatus.NotSubscribed,
    };
    expect(planOf(own)).toMatchObject({ planId: 'p', planBucketName: 'Calculation' });
    expect(planOf({ ...own, subscriptionStatus: SubscriptionStatus.Subscribed })).toEqual({});
});
