import { marshall } from '@aws-sdk/util-dynamodb';
import {
    OpeningRepertoire,
    OpeningVisibility,
} from '@jackstenglein/chess-dojo-common/src/openings/database';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchRepertoire, listOwnedRepertoires } from './database';

const mocks = vi.hoisted(() => ({
    dynamoSend: vi.fn(),
    readRepertoirePgn: vi.fn(),
    writeRepertoirePgn: vi.fn(),
}));

vi.mock('../directoryService/database', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../directoryService/database')>();
    return {
        ...actual,
        dynamo: { send: mocks.dynamoSend },
    };
});

vi.mock('./pgnStorage', () => ({
    readRepertoirePgn: mocks.readRepertoirePgn,
    writeRepertoirePgn: mocks.writeRepertoirePgn,
}));

const owner = 'alice';
const id = '11111111-1111-4111-8111-111111111111';

function stored(overrides: Record<string, unknown> = {}) {
    const item: OpeningRepertoire & { pgnInS3?: boolean } = {
        owner,
        id,
        name: 'Italian',
        color: 'white',
        active: true,
        visibility: OpeningVisibility.private,
        pgn: '1. e4 *',
        moveCount: 1,
        ownerColor: `${owner}#white`,
        createdAt: '2026-12-13T12:00:00.000Z',
        updatedAt: '2026-12-13T12:00:00.000Z',
        schemaVersion: 1,
        ...overrides,
    };
    return marshall(item, { removeUndefinedValues: true });
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.writeRepertoirePgn.mockResolvedValue(undefined);
});

describe('fetchRepertoire', () => {
    it('returns a legacy Dynamo PGN without touching S3', async () => {
        mocks.dynamoSend.mockResolvedValue({ Item: stored() });
        const repertoire = await fetchRepertoire(owner, id);
        expect(repertoire?.pgn).toBe('1. e4 *');
        expect(mocks.readRepertoirePgn).not.toHaveBeenCalled();
    });

    it('loads PGN from S3 when pgnInS3 is set', async () => {
        mocks.dynamoSend.mockResolvedValue({
            Item: stored({ pgn: undefined, pgnInS3: true }),
        });
        mocks.readRepertoirePgn.mockResolvedValue('1. d4 d5 *');
        const repertoire = await fetchRepertoire(owner, id);
        expect(repertoire?.pgn).toBe('1. d4 d5 *');
        expect(mocks.readRepertoirePgn).toHaveBeenCalledWith(owner, id);
    });

    it('migrates a legacy PGN to S3 when asked', async () => {
        mocks.dynamoSend.mockResolvedValueOnce({ Item: stored() }).mockResolvedValueOnce({});
        const repertoire = await fetchRepertoire(owner, id, { migrate: true });
        expect(repertoire?.pgn).toBe('1. e4 *');
        expect(mocks.writeRepertoirePgn).toHaveBeenCalledWith(owner, id, '1. e4 *');
        expect(mocks.dynamoSend).toHaveBeenCalledTimes(2);
    });
});

describe('listOwnedRepertoires', () => {
    it('lists items that no longer store pgn on the Dynamo row', async () => {
        mocks.dynamoSend.mockResolvedValue({
            Items: [stored({ pgn: undefined, pgnInS3: true })],
        });
        const repertoires = await listOwnedRepertoires(owner);
        expect(repertoires).toHaveLength(1);
        expect(repertoires[0].pgn).toBe('');
        expect(repertoires[0].name).toBe('Italian');
        expect(mocks.readRepertoirePgn).not.toHaveBeenCalled();
    });
});
