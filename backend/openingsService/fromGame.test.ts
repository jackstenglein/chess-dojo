import { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFromGameCitationComment, handler } from './fromGame';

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
    process.env.frontendHost = 'https://www.chessdojo.club';
    mocks.fetchRepertoire.mockResolvedValue({
        owner: 'alice',
        id: 'rep1',
        color: 'white',
        access: {},
        pgn: '',
    });
    mocks.dynamoSend.mockResolvedValue({
        Item: {
            pgn: {
                S: '[White "Alice"]\n[Black "Bob"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6',
            },
            headers: {
                M: {
                    White: { S: 'Alice' },
                    Black: { S: 'Bob' },
                },
            },
        },
    });
    mocks.updateRepertoire.mockResolvedValue({ ok: true });
});

describe('buildFromGameCitationComment', () => {
    it('builds a markdown player-name link', () => {
        expect(
            buildFromGameCitationComment({
                white: 'Alice',
                black: 'Bob',
                cohort: '1800-1900',
                id: 'abc',
                host: 'https://www.chessdojo.club',
            }),
        ).toBe('[Alice - Bob](https://www.chessdojo.club/games/1800-1900/abc)');
    });

    it('falls back to NN when a name is missing', () => {
        expect(
            buildFromGameCitationComment({
                white: '  ',
                cohort: '1500-1600',
                id: 'g1',
                host: 'https://www.chessdojo.club/',
            }),
        ).toBe('[NN - NN](https://www.chessdojo.club/games/1500-1600/g1)');
    });

    it('escapes brackets in player names', () => {
        expect(
            buildFromGameCitationComment({
                white: 'Al[ice]',
                black: 'Bo]b',
                cohort: 'c',
                id: 'i',
                host: 'https://www.chessdojo.club',
            }),
        ).toBe('[Al\\[ice\\] - Bo\\]b](https://www.chessdojo.club/games/c/i)');
    });
});

describe('fromGame handler', () => {
    it('merges the game’s SAN moves through the clicked ply with a citation comment', async () => {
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
        expect(pgn).toContain('[Alice - Bob](https://www.chessdojo.club/games/1500-1600/game1)');
        expect(pgn).not.toContain('Dojo game:');
    });

    it('uses PGN headers when Dynamo headers are absent', async () => {
        mocks.dynamoSend.mockResolvedValue({
            Item: {
                pgn: {
                    S: '[White "Carlsen"]\n[Black "Nakamura"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6',
                },
            },
        });

        const result = (await handler(
            event(request),
            {} as never,
            () => undefined,
        )) as APIGatewayProxyStructuredResultV2;

        expect(result.statusCode).toBe(200);
        const pgn = mocks.updateRepertoire.mock.calls[0][3].pgn as string;
        expect(pgn).toContain(
            '[Carlsen - Nakamura](https://www.chessdojo.club/games/1500-1600/game1)',
        );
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
