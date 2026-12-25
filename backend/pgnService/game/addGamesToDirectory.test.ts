import { BatchWriteItemCommand, UpdateItemCommand } from '@aws-sdk/client-dynamodb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game } from './types';

const { mockSend } = vi.hoisted(() => ({ mockSend: vi.fn() }));

vi.mock('@aws-sdk/client-dynamodb', async () => {
    const actual = await vi.importActual<typeof import('@aws-sdk/client-dynamodb')>(
        '@aws-sdk/client-dynamodb',
    );
    class MockDynamoDBClient {
        send = mockSend;
    }
    return { ...actual, DynamoDBClient: MockDynamoDBClient };
});

import { addGamesToDirectory } from './create';

function makeGame(id: string): Game {
    return {
        cohort: '1800-1900',
        id,
        white: 'white',
        black: 'black',
        date: '2025.06.17',
        createdAt: '2025-06-17T00:00:00.000Z',
        updatedAt: '2025-06-17T00:00:00.000Z',
        owner: 'me',
        ownerDisplayName: 'Me',
        ownerPreviousCohort: '',
        headers: { White: 'White', Black: 'Black', Date: '2025.06.17', Site: '', Result: '*' },
        orientation: 'white',
        comments: [],
        positionComments: {},
        unlisted: true,
        pgn: '1. e4 e5 *',
        directories: ['me/mygames'],
    };
}

/** Makes directory updates fail with the given error. All other requests succeed. */
function failDirectoryUpdate(err: Error) {
    mockSend.mockImplementation((command: unknown) =>
        command instanceof UpdateItemCommand ? Promise.reject(err) : Promise.resolve({}),
    );
}

describe('addGamesToDirectory', () => {
    beforeEach(() => {
        mockSend.mockReset();
    });

    it('returns nothing and keeps the directory on success', async () => {
        mockSend.mockResolvedValue({ Attributes: {} });
        const games = [makeGame('1'), makeGame('2')];

        await expect(addGamesToDirectory('me', 'mygames', games)).resolves.toBeUndefined();

        expect(mockSend).toHaveBeenCalledOnce();
        expect(games[0].directories).toEqual(['me/mygames']);
    });

    it('reports a full folder and saves the games without it', async () => {
        const err = new Error('Item size to update has exceeded the maximum allowed size');
        err.name = 'ValidationException';
        failDirectoryUpdate(err);
        const games = [makeGame('1'), makeGame('2')];

        const message = await addGamesToDirectory('me', 'mygames', games);

        expect(message).toContain('This folder is full');
        const put = mockSend.mock.calls[1][0];
        expect(put).toBeInstanceOf(BatchWriteItemCommand);
        const [requests] = Object.values((put as BatchWriteItemCommand).input.RequestItems ?? {});
        expect(requests).toHaveLength(2);
        for (const request of requests) {
            expect(request.PutRequest?.Item).not.toHaveProperty('directories');
        }
    });

    it('reports other failures', async () => {
        failDirectoryUpdate(new Error('timeout'));
        await expect(addGamesToDirectory('me', 'mygames', [makeGame('1')])).resolves.toBe(
            'Temporary server error',
        );
    });
});
