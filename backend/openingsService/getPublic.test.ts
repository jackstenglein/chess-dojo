import {
    OpeningRepertoire,
    OpeningVisibility,
} from '@jackstenglein/chess-dojo-common/src/openings/database';
import { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handler } from './getPublic';

const mocks = vi.hoisted(() => ({
    fetchRepertoire: vi.fn(),
}));

vi.mock('./database', async (importOriginal) => {
    const actual = await importOriginal<typeof import('./database')>();
    return { ...actual, fetchRepertoire: mocks.fetchRepertoire };
});

const owner = 'alice';
const id = '11111111-1111-4111-8111-111111111111';

function repertoire(visibility: OpeningVisibility): OpeningRepertoire {
    return {
        owner,
        id,
        name: 'Italian',
        color: 'white',
        active: true,
        visibility,
        pgn: '',
        moveCount: 0,
        ownerColor: `${owner}#white`,
        createdAt: '2026-12-13T12:00:00.000Z',
        updatedAt: '2026-12-13T12:00:00.000Z',
        schemaVersion: 1,
    };
}

function event(): APIGatewayProxyEventV2 {
    return {
        pathParameters: { owner, id },
    } as unknown as APIGatewayProxyEventV2;
}

beforeEach(() => {
    vi.resetAllMocks();
});

describe('getPublic handler', () => {
    it('returns a public repertoire', async () => {
        mocks.fetchRepertoire.mockResolvedValue(repertoire(OpeningVisibility.public));

        const response = (await handler(
            event(),
            {} as never,
            () => undefined,
        )) as APIGatewayProxyStructuredResultV2;

        expect(response.statusCode).toBe(200);
        expect(JSON.parse(response.body!).repertoire.id).toBe(id);
    });

    it('returns 404 for private repertoires', async () => {
        mocks.fetchRepertoire.mockResolvedValue(repertoire(OpeningVisibility.private));

        const response = (await handler(
            event(),
            {} as never,
            () => undefined,
        )) as APIGatewayProxyStructuredResultV2;

        expect(response.statusCode).toBe(404);
    });

    it('returns 404 when missing', async () => {
        mocks.fetchRepertoire.mockResolvedValue(undefined);

        const response = (await handler(
            event(),
            {} as never,
            () => undefined,
        )) as APIGatewayProxyStructuredResultV2;

        expect(response.statusCode).toBe(404);
    });
});
