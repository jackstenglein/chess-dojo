import { marshall } from '@aws-sdk/util-dynamodb';
import { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handler, toSignup } from './adminLandingPages';

const mocks = vi.hoisted(() => ({ dynamoSend: vi.fn(), getUser: vi.fn() }));

vi.mock('../directoryService/database', () => ({
    dynamo: { send: mocks.dynamoSend },
    getUser: mocks.getUser,
    USER_TABLE: 'test-users',
}));

/** Accounts per cohort, as the users table's cohort index returns them. */
const users: Record<string, object[]> = {
    NO_COHORT: [
        {
            username: 'guideuser',
            email: 'a@EXAMPLE.com',
            createdAt: '2026-12-19T00:00:00Z',
            subscriptionStatus: 'SUBSCRIBED',
            subscriptionTier: 'BASIC',
        },
    ],
};

/** The items stored under each hash key of the lead table. */
const table: Record<string, object[]> = {
    TACTICS_RUN: [
        {
            hash: 'TACTICS_RUN',
            range: 'run-1',
            runId: 'run-1',
            visitorId: 'visitor-aaaaaaaa',
            createdAt: '2026-12-18T10:00:00Z',
            test: 'openings',
            rating: 1400,
            sd: 200,
            answers: [],
            solved: 7,
            total: 12,
        },
        {
            hash: 'TACTICS_RUN',
            range: 'run-2',
            runId: 'run-2',
            visitorId: 'visitor-bbbbbbbb',
            createdAt: '2026-12-18T11:00:00Z',
            test: 'endgames',
            rating: 1500,
            sd: 200,
            answers: [],
            solved: 8,
            total: 12,
        },
    ],
    TACTICS_ASSESSMENT: [
        {
            hash: 'TACTICS_ASSESSMENT',
            range: 'a@example.com',
            email: 'A@example.com',
            createdAt: '2026-12-18T10:05:00Z',
            visitorId: 'visitor-aaaaaaaa',
            overall: 1400,
            opening: 1400,
            attribution: { utm_source: 'youtube' },
        },
    ],
    SUBMITTED_LEAD: [
        {
            hash: 'SUBMITTED_LEAD',
            range: 'class@example.com',
            createdAt: '2026-12-01T00:00:00Z',
            classId: 'CALCULATION',
        },
    ],
};

async function call(): Promise<APIGatewayProxyStructuredResultV2> {
    const event = {
        requestContext: { authorizer: { jwt: { claims: { 'cognito:username': 'admin' } } } },
    } as unknown as APIGatewayProxyEventV2;
    return (await handler(
        event,
        {} as never,
        () => undefined,
    )) as APIGatewayProxyStructuredResultV2;
}

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.getUser.mockReset().mockResolvedValue({ username: 'admin', isAdmin: true });
    mocks.dynamoSend.mockReset().mockImplementation((command: { input: object }) => {
        const input = command.input as {
            IndexName?: string;
            ExpressionAttributeValues: Record<string, { S: string }>;
        };
        const items =
            input.IndexName === 'CohortIdx'
                ? (users[input.ExpressionAttributeValues[':cohort'].S] ?? [])
                : (table[input.ExpressionAttributeValues[':hash'].S] ?? []);
        return Promise.resolve({ Items: items.map((item) => marshall(item)) });
    });
});

describe('admin landing pages', () => {
    it('lists sign-ups with their accounts, and runs newest first with emails matched by visitor', async () => {
        const result = await call();
        expect(result.statusCode).toBe(200);
        const body = JSON.parse(result.body ?? '{}');
        expect(body.tacticsRuns.map((run: { runId: string }) => run.runId)).toEqual([
            'run-2',
            'run-1',
        ]);
        expect(body.tacticsRuns[1].email).toBe('A@example.com');
        expect(body.tacticsRuns[0].email).toBeUndefined();
        expect(body.tacticsRuns[0].hash).toBeUndefined();
        expect(body.signups.TACTICS_ASSESSMENT[0]).toMatchObject({
            email: 'A@example.com',
            source: 'youtube',
            details: { overall: 1400, opening: 1400, visitorId: 'visitor-aaaaaaaa' },
        });
        expect(body.signups.TACTICS_ASSESSMENT[0].account).toEqual({
            username: 'guideuser',
            createdAt: '2026-12-19T00:00:00Z',
            subscriptionStatus: 'SUBSCRIBED',
            subscriptionTier: 'BASIC',
        });
        expect(body.signups.LIVE_CLASS[0].email).toBe('class@example.com');
        expect(body.signups.LIVE_CLASS[0].account).toBeUndefined();
        expect(body.signups.RUSH_DEMO).toEqual([]);
    });

    it('turns away anyone who is not an admin', async () => {
        mocks.getUser.mockResolvedValue({ username: 'member', isAdmin: false });
        expect((await call()).statusCode).toBe(403);
        expect(mocks.dynamoSend).not.toHaveBeenCalled();
    });

    it('lets junior admins in', async () => {
        mocks.getUser.mockResolvedValue({
            username: 'junior',
            isAdmin: false,
            isJuniorAdmin: true,
        });
        expect((await call()).statusCode).toBe(200);
    });

    it('takes the email from the key when the record has none', () => {
        expect(toSignup({ range: 'x@example.com', classId: 'CALCULATION' })).toEqual({
            email: 'x@example.com',
            createdAt: undefined,
            source: undefined,
            details: { classId: 'CALCULATION' },
        });
    });
});
