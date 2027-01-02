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
    listOwnedRepertoires: vi.fn(),
    writeRepertoirePgn: vi.fn(),
    deleteRepertoirePgn: vi.fn(),
}));

vi.mock('./database', async (importOriginal) => {
    const actual = await importOriginal<typeof import('./database')>();
    return {
        ...actual,
        dynamo: { send: mocks.dynamoSend },
        getUser: mocks.getUser,
        sumColorMoveCount: mocks.sumColorMoveCount,
        listOwnedRepertoires: mocks.listOwnedRepertoires,
    };
});

vi.mock('./pgnStorage', () => ({
    writeRepertoirePgn: mocks.writeRepertoirePgn,
    deleteRepertoirePgn: mocks.deleteRepertoirePgn,
}));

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
    mocks.listOwnedRepertoires.mockResolvedValue([]);
    mocks.writeRepertoirePgn.mockResolvedValue(undefined);
    mocks.deleteRepertoirePgn.mockResolvedValue(undefined);
});

describe('create handler', () => {
    it('creates a private repertoire for a free user under the move cap', async () => {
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
        expect(body.repertoire.visibility).toBe('private');
        expect(body.colorCap).toBe(FREE_MOVE_CAP_PER_COLOR);
        expect(body.accessRole).toBe('OWNER');
        expect(mocks.dynamoSend).toHaveBeenCalled();
        expect(mocks.writeRepertoirePgn).toHaveBeenCalledWith('alice', expect.any(String), '');
        const put = mocks.dynamoSend.mock.calls[0][0];
        expect(put.input.Item.pgn).toBeUndefined();
        expect(put.input.Item.pgnInS3).toEqual({ BOOL: true });
    });

    it('allows private visibility for free users', async () => {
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

        expect(response.statusCode).toBe(200);
        expect(JSON.parse(response.body!).repertoire.visibility).toBe('private');
    });

    it('creates a public repertoire when visibility is public', async () => {
        mocks.getUser.mockResolvedValue({
            username: 'alice',
            subscriptionStatus: SubscriptionStatus.NotSubscribed,
            subscriptionTier: SubscriptionTier.Free,
        });

        const response = (await handler(
            event({ name: 'Italian', color: 'white', visibility: 'public' }),
            {} as never,
            () => undefined,
        )) as APIGatewayProxyStructuredResultV2;

        expect(response.statusCode).toBe(200);
        expect(JSON.parse(response.body!).repertoire.visibility).toBe('public');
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

    describe('from a suggested training plan task', () => {
        const freeUser = {
            username: 'alice',
            subscriptionStatus: SubscriptionStatus.NotSubscribed,
            subscriptionTier: SubscriptionTier.Free,
        };

        async function create(body: object) {
            const response = (await handler(
                event(body),
                {} as never,
                () => undefined,
            )) as APIGatewayProxyStructuredResultV2;
            return { response, body: JSON.parse(response.body!) };
        }

        it('creates a private black repertoire that starts with white’s first move', async () => {
            mocks.getUser.mockResolvedValue(freeUser);

            const { response, body } = await create({
                name: 'Response to 1. e4',
                color: 'black',
                trainingPlan: { task: 'e4', requirementId: 'req-e4' },
            });

            expect(response.statusCode).toBe(200);
            expect(body.repertoire).toMatchObject({
                name: 'Response to 1. e4',
                color: 'black',
                visibility: 'private',
                moveCount: 1,
                trainingPlan: { task: 'e4', requirementId: 'req-e4' },
            });
            expect(body.repertoire.pgn).toContain('1. e4');
        });

        it('creates an empty white repertoire for the white task', async () => {
            mocks.getUser.mockResolvedValue(freeUser);

            const { body } = await create({
                name: 'White Repertoire',
                color: 'white',
                trainingPlan: { task: 'white', requirementId: 'req-white' },
            });

            expect(body.repertoire).toMatchObject({ color: 'white', pgn: '', moveCount: 0 });
        });

        it('ignores a client-supplied pgn', async () => {
            mocks.getUser.mockResolvedValue(freeUser);

            const { body } = await create({
                name: 'Response to 1. d4',
                color: 'black',
                pgn: '1. e4 e5 2. Nf3 *',
                trainingPlan: { task: 'd4', requirementId: 'req-d4' },
            });

            expect(body.repertoire.pgn).toContain('1. d4');
            expect(body.repertoire.pgn).not.toContain('e5');
        });

        it('rejects a second repertoire for the same task', async () => {
            mocks.getUser.mockResolvedValue(freeUser);
            mocks.listOwnedRepertoires.mockResolvedValue([
                { id: 'old', trainingPlan: { task: 'e4', requirementId: 'req-e4' } },
            ]);

            const { response } = await create({
                name: 'Response to 1. e4',
                color: 'black',
                trainingPlan: { task: 'e4', requirementId: 'req-e4' },
            });

            expect(response.statusCode).toBe(409);
        });

        it('rejects the wrong color for the task', async () => {
            mocks.getUser.mockResolvedValue(freeUser);

            const { response } = await create({
                name: 'Response to 1. e4',
                color: 'white',
                trainingPlan: { task: 'e4', requirementId: 'req-e4' },
            });

            expect(response.statusCode).toBe(400);
        });

        it('still enforces the free move budget', async () => {
            mocks.getUser.mockResolvedValue(freeUser);
            mocks.sumColorMoveCount.mockResolvedValue(FREE_MOVE_CAP_PER_COLOR);

            const { response } = await create({
                name: 'Response to 1. c4',
                color: 'black',
                trainingPlan: { task: 'c4', requirementId: 'req-c4' },
            });

            expect(response.statusCode).toBe(403);
        });
    });
});
