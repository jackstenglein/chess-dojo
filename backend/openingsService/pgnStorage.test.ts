import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readRepertoirePgn, repertoirePgnKey } from './pgnStorage';

const mocks = vi.hoisted(() => ({
    send: vi.fn(),
}));

vi.mock('@aws-sdk/client-s3', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@aws-sdk/client-s3')>();
    return {
        ...actual,
        S3Client: class {
            send = mocks.send;
        },
    };
});

describe('repertoirePgnKey', () => {
    it('encodes the owner as one path segment', () => {
        expect(repertoirePgnKey('google_123', 'rep-1')).toBe('repertoires/google_123/rep-1.pgn');
        expect(repertoirePgnKey('a/b', 'rep-1')).toBe('repertoires/a%2Fb/rep-1.pgn');
    });
});

describe('readRepertoirePgn', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        process.env.openingsBucket = 'chess-dojo-test-openings-repertoires';
    });

    it('returns the object body', async () => {
        mocks.send.mockResolvedValue({
            Body: { transformToString: async () => '1. e4 e5 *' },
        });
        await expect(readRepertoirePgn('alice', 'rep-1')).resolves.toBe('1. e4 e5 *');
    });

    it('returns undefined when the object is missing', async () => {
        const err = new Error('missing');
        err.name = 'NoSuchKey';
        mocks.send.mockRejectedValue(err);
        await expect(readRepertoirePgn('alice', 'rep-1')).resolves.toBeUndefined();
    });
});
