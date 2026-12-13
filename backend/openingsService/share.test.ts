import { marshall } from '@aws-sdk/util-dynamodb';
import {
    OpeningAccessRole,
    OpeningRepertoire,
    OpeningVisibility,
} from '@jackstenglein/chess-dojo-common/src/openings/database';
import {
    SubscriptionStatus,
    SubscriptionTier,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handler } from './share';

const mocks = vi.hoisted(() => ({
    dynamoSend: vi.fn(),
    getUser: vi.fn(),
    fetchRepertoire: vi.fn(),
    sumColorMoveCount: vi.fn(),
    syncShareIndex: vi.fn(),
}));

vi.mock('./database', async (importOriginal) => {
    const actual = await importOriginal<typeof import('./database')>();
    return {
        ...actual,
        dynamo: { send: mocks.dynamoSend },
        getUser: mocks.getUser,
        fetchRepertoire: mocks.fetchRepertoire,
        sumColorMoveCount: mocks.sumColorMoveCount,
    };
});

vi.mock('./shareIndex', () => ({
    syncShareIndex: mocks.syncShareIndex,
}));

const owner = 'alice';
const id = '11111111-1111-4111-8111-111111111111';

function repertoire(overrides: Partial<OpeningRepertoire> = {}): OpeningRepertoire {
    return {
        owner,
        id,
        name: 'Italian',
        color: 'white',
        active: true,
        visibility: OpeningVisibility.private,
        pgn: '',
        moveCount: 0,
        access: {},
        ownerColor: `${owner}#white`,
        createdAt: '2026-12-13T12:00:00.000Z',
        updatedAt: '2026-12-13T12:00:00.000Z',
        schemaVersion: 1,
        ...overrides,
    };
}

function event(body: object, username = owner): APIGatewayProxyEventV2 {
    return {
        body: JSON.stringify(body),
        pathParameters: { owner, id },
        requestContext: {
            authorizer: { jwt: { claims: { 'cognito:username': username }, scopes: [] } },
        },
    } as unknown as APIGatewayProxyEventV2;
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.sumColorMoveCount.mockResolvedValue(0);
    mocks.syncShareIndex.mockResolvedValue(undefined);
});

describe('share handler', () => {
    it('allows Core+ owners to set Viewer/Editor access', async () => {
        const existing = repertoire();
        const updated = repertoire({
            access: { bob: OpeningAccessRole.EDITOR },
            updatedAt: '2026-12-13T13:00:00.000Z',
        });
        mocks.fetchRepertoire.mockResolvedValue(existing);
        mocks.getUser.mockResolvedValue({
            username: owner,
            subscriptionStatus: SubscriptionStatus.Subscribed,
            subscriptionTier: SubscriptionTier.Basic,
        });
        mocks.dynamoSend.mockResolvedValue({ Attributes: marshall(updated) });

        const response = (await handler(
            event({ owner, id, access: { bob: 'EDITOR' } }),
            {} as never,
            () => undefined,
        )) as APIGatewayProxyStructuredResultV2;

        expect(response.statusCode).toBe(200);
        expect(mocks.syncShareIndex).toHaveBeenCalledWith(existing, { bob: 'EDITOR' });
        expect(JSON.parse(response.body!).repertoire.access.bob).toBe('EDITOR');
    });

    it('rejects free owners (downgrade keeps Editors but blocks new invites)', async () => {
        mocks.fetchRepertoire.mockResolvedValue(
            repertoire({ access: { bob: OpeningAccessRole.EDITOR } }),
        );
        mocks.getUser.mockResolvedValue({
            username: owner,
            subscriptionStatus: SubscriptionStatus.NotSubscribed,
            subscriptionTier: SubscriptionTier.Free,
        });

        const response = (await handler(
            event({ owner, id, access: { bob: 'EDITOR', carol: 'VIEWER' } }),
            {} as never,
            () => undefined,
        )) as APIGatewayProxyStructuredResultV2;

        expect(response.statusCode).toBe(403);
        expect(mocks.dynamoSend).not.toHaveBeenCalled();
        expect(mocks.syncShareIndex).not.toHaveBeenCalled();
    });
});
