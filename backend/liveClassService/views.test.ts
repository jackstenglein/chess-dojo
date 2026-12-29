import {
    SubscriptionStatus,
    SubscriptionTier,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { LiveClass } from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock('@aws-sdk/client-dynamodb', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    DynamoDBClient: class {
        send = mocks.send;
    },
}));
vi.mock('@aws-sdk/s3-request-presigner', () => ({
    getSignedUrl: () => Promise.resolve('https://signed'),
}));

import { marshall } from '@aws-sdk/util-dynamodb';
import { getClassViews, handler as getViews } from './admin/getViews';
import { handler as getRecording } from './getRecording';

const S3_KEY = 'GAME_REVIEW/team-lasker/2026-12-10';
const event = {
    requestContext: { authorizer: { jwt: { claims: { 'cognito:username': 'user' } } } },
    queryStringParameters: { s3Key: S3_KEY },
};
const run = (handler: unknown) =>
    (handler as (e: object) => Promise<{ statusCode: number; body: string }>)(event);
const user = (tier: SubscriptionTier) => ({
    Item: marshall({
        username: 'user',
        subscriptionStatus: SubscriptionStatus.Subscribed,
        subscriptionTier: tier,
    }),
});

describe('getClassViews', () => {
    const workshop = {
        type: SubscriptionTier.Lecture,
        id: '1',
        name: 'Calculation',
        recordings: [
            { date: '2026-10-03', s3Key: 'a', url: 'https://www.youtube.com/embed/aaaaaaaaaaa' },
            { date: '2026-10-03', s3Key: 'a', url: 'https://www.youtube.com/embed/bbbbbbbbbbb' },
            { date: '2026-10-10', s3Key: 'c', url: 'https://www.youtube.com/embed/ccccccccccc' },
        ],
    } as unknown as LiveClass;
    const review = {
        type: SubscriptionTier.GameReview,
        id: '2',
        name: 'Team Lasker',
        recordings: [
            { date: '2026-12-10', s3Key: S3_KEY },
            { date: '2026-12-03', s3Key: 'unwatched' },
        ],
    } as unknown as LiveClass;
    const siteViews = [
        { id: 'a', views: 5 },
        { id: S3_KEY, views: 3 },
    ];
    const views = (youtube?: Map<string, number>) =>
        getClassViews([workshop, review], siteViews, youtube).map((c) =>
            c.recordings.map((r) => r.views),
        );

    it('adds YouTube and site views, using each site counter once', () => {
        const youtube = new Map([
            ['aaaaaaaaaaa', 10],
            ['bbbbbbbbbbb', 1],
        ]);
        expect(views(youtube)).toEqual([
            [15, 1, undefined],
            [3, 0],
        ]);
    });

    it('still returns site views when YouTube is unavailable', () => {
        expect(views()).toEqual([
            [undefined, undefined, undefined],
            [3, 0],
        ]);
    });
});

describe('view handlers', () => {
    beforeEach(() => {
        mocks.send.mockReset();
    });

    it('only returns views to admins', async () => {
        mocks.send.mockResolvedValueOnce(user(SubscriptionTier.GameReview));
        expect((await run(getViews)).statusCode).toBe(403);
        expect(mocks.send).toHaveBeenCalledTimes(1);
    });

    it('counts a view when a recording is opened', async () => {
        mocks.send
            .mockResolvedValueOnce(user(SubscriptionTier.GameReview))
            .mockResolvedValueOnce({});
        expect((await run(getRecording)).statusCode).toBe(200);
        const { input } = mocks.send.mock.calls[1][0];
        expect(input.Key).toEqual(marshall({ type: 'RECORDING_VIEWS', id: S3_KEY }));
        expect(input.UpdateExpression).toContain('ADD');
    });

    it('does not count a view without access', async () => {
        mocks.send.mockResolvedValueOnce(user(SubscriptionTier.Lecture));
        expect((await run(getRecording)).statusCode).toBe(403);
        expect(mocks.send).toHaveBeenCalledTimes(1);
    });

    it('still plays the recording when counting fails', async () => {
        mocks.send
            .mockResolvedValueOnce(user(SubscriptionTier.GameReview))
            .mockRejectedValueOnce(new Error('down'));
        const result = await run(getRecording);
        expect(result.statusCode).toBe(200);
        expect(result.body).toContain('https://signed');
    });
});
