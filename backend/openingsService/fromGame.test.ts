import { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handler } from './fromGame';

const mocks = vi.hoisted(() => ({
    dynamoSend: vi.fn(),
    fetchRepertoire: vi.fn(),
    updateRepertoire: vi.fn(),
}));

vi.mock('./database', async (importOriginal) => {
    const actual = await importOriginal<typeof import('./database')>();
    return {
        ...actual,
        dynamo: { send: mocks.dynamoSend },
        fetchRepertoire: mocks.fetchRepertoire,
    };
});

vi.mock('./update', () => ({ updateRepertoire: mocks.updateRepertoire }));

function event(body: object): APIGatewayProxyEventV2 {
    return {
        body: JSON.stringify(body),
        requestContext: {
            authorizer: { jwt: { claims: { 'cognito:username': 'alice' }, scopes: [] } },
        },
    } as unknown as APIGatewayProxyEventV2;
}

const request = {
    targetOwner: 'alice',
    targetId: 'rep1',
    game: { cohort: '1500-1600', id: 'game1' },
    throughPly: 3,
    color: 'white',
    previewSans: ['e4', 'e5', 'Nf3'],
};

beforeEach(() => {
    vi.resetAllMocks();
    mocks.fetchRepertoire.mockResolvedValue({
        owner: 'alice',
        id: 'rep1',
        color: 'white',
        access: {},
        pgn: '',
    });
    mocks.dynamoSend.mockResolvedValue({
        Item: { pgn: { S: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6' } },
    });
    mocks.updateRepertoire.mockResolvedValue({ ok: true });
});

describe('fromGame handler', () => {
    it('merges the game’s SAN moves through the clicked ply', async () => {
        const result = (await handler(
            event(request),
            {} as never,
            () => undefined,
        )) as APIGatewayProxyStructuredResultV2;

        expect(result.statusCode).toBe(200);
        expect(mocks.updateRepertoire).toHaveBeenCalledTimes(1);
        const pgn = mocks.updateRepertoire.mock.calls[0][3].pgn as string;
        expect(pgn).toContain('1. e4 e5 2. Nf3');
        expect(pgn).not.toContain('Nc6');
    });

    it('rejects a preview that differs from the game', async () => {
        const result = (await handler(
            event({ ...request, previewSans: ['e4', 'e5', 'Nc3'] }),
            {} as never,
            () => undefined,
        )) as APIGatewayProxyStructuredResultV2;

        expect(result.statusCode).toBe(400);
        expect(mocks.updateRepertoire).not.toHaveBeenCalled();
    });
});
