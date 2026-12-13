import {
    SubscriptionStatus,
    SubscriptionTier,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { FREE_MOVE_CAP_PER_COLOR } from '@jackstenglein/chess-dojo-common/src/openings/config';
import { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handler } from './create';

const mocks = vi.hoisted(() => ({
    dynamoSend: vi.fn(),
    getUser: vi.fn(),
    sumColorMoveCount: vi.fn(),
}));

vi.mock('./database', async (importOriginal) => {
    const actual = await importOriginal<typeof import('./database')>();
    return {
        ...actual,
        dynamo: { send: mocks.dynamoSend },
        getUser: mocks.getUser,
        sumColorMoveCount: mocks.sumColorMoveCount,
    };
});

function event(body: object, username = 'alice'): APIGatewayProxyEventV2 {
    return {
        body: JSON.stringify(body),
        requestContext: {
            authorizer: { jwt: { claims: { 'cognito:username': username }, scopes: [] } },
        },
    } as unknown as APIGatewayProxyEventV2;
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.sumColorMoveCount.mockResolvedValue(0);
    mocks.dynamoSend.mockResolvedValue({});
});

describe('create handler', () => {
    it('creates a public repertoire for a free user under the move cap', async () => {
        mocks.getUser.mockResolvedValue({
            username: 'alice',
            subscriptionStatus: SubscriptionStatus.NotSubscribed,
            subscriptionTier: SubscriptionTier.Free,
        });

        const response = (await handler(
            event({ name: 'Italian', color: 'white', pgn: '' }),
            {} as never,
            () => undefined,
        )) as APIGatewayProxyStructuredResultV2;

        expect(response.statusCode).toBe(200);
        const body = JSON.parse(response.body!);
        expect(body.repertoire.name).toBe('Italian');
        expect(body.repertoire.visibility).toBe('public');
        expect(body.colorCap).toBe(FREE_MOVE_CAP_PER_COLOR);
        expect(body.accessRole).toBe('OWNER');
        expect(mocks.dynamoSend).toHaveBeenCalled();
    });

    it('rejects private visibility for free users', async () => {
        mocks.getUser.mockResolvedValue({
            username: 'alice',
            subscriptionStatus: SubscriptionStatus.NotSubscribed,
            subscriptionTier: SubscriptionTier.Free,
        });

        const response = (await handler(
            event({ name: 'Secret', color: 'black', visibility: 'private' }),
            {} as never,
            () => undefined,
        )) as APIGatewayProxyStructuredResultV2;

        expect(response.statusCode).toBe(403);
        expect(JSON.parse(response.body!).message).toMatch(/Core/i);
    });

    it('rejects when free color budget would be exceeded', async () => {
        mocks.getUser.mockResolvedValue({
            username: 'alice',
            subscriptionStatus: SubscriptionStatus.NotSubscribed,
            subscriptionTier: SubscriptionTier.Free,
        });
        mocks.sumColorMoveCount.mockResolvedValue(FREE_MOVE_CAP_PER_COLOR);

        const response = (await handler(
            event({
                name: 'Overflow',
                color: 'white',
                pgn: '[Event "?"]\n\n1. e4 e5 *',
            }),
            {} as never,
            () => undefined,
        )) as APIGatewayProxyStructuredResultV2;

        expect(response.statusCode).toBe(403);
        expect(JSON.parse(response.body!).message).toMatch(/budget/i);
    });

    it('allows private repertoires and unlimited moves for Core+', async () => {
        mocks.getUser.mockResolvedValue({
            username: 'alice',
            subscriptionStatus: SubscriptionStatus.Subscribed,
            subscriptionTier: SubscriptionTier.Basic,
        });
        mocks.sumColorMoveCount.mockResolvedValue(500);

        const response = (await handler(
            event({ name: 'Najdorf', color: 'black', visibility: 'private' }),
            {} as never,
            () => undefined,
        )) as APIGatewayProxyStructuredResultV2;

        expect(response.statusCode).toBe(200);
        const body = JSON.parse(response.body!);
        expect(body.repertoire.visibility).toBe('private');
        expect(body.colorCap).toBeNull();
    });
});
