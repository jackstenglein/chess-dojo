import { AxiosError, AxiosResponse } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getMock = vi.hoisted(() => vi.fn());
const getSecretMock = vi.hoisted(() => vi.fn());

vi.mock('axios', async (importOriginal) => {
    const original = await importOriginal<typeof import('axios')>();
    return { ...original, default: { get: getMock, isAxiosError: original.isAxiosError } };
});
vi.mock('./secret', () => ({ getSecret: getSecretMock }));

const request = { chesscomUsername: 'chesscomUser', lichessUsername: 'lichessUser' };

function httpError(status: number) {
    return new AxiosError(`status ${status}`, undefined, undefined, undefined, {
        status,
    } as AxiosResponse);
}

/** Answers Chess.com normally and Lichess with each of the given results in turn. */
function mockLichess(...results: unknown[]) {
    getMock.mockImplementation((url: string) => {
        if (url.includes('chess.com')) {
            return Promise.resolve({ data: {} });
        }
        const result = results.shift();
        return result instanceof Error ? Promise.reject(result) : Promise.resolve({ data: result });
    });
}

function lichessCalls() {
    return getMock.mock.calls.filter(([url]) => (url as string).includes('lichess.org'));
}

describe('validateUsernames', () => {
    let validateUsernames: typeof import('./validateUsernames').validateUsernames;

    beforeEach(async () => {
        vi.resetModules();
        vi.resetAllMocks();
        vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 500 });
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        getSecretMock.mockResolvedValue('test-token');
        ({ validateUsernames } = await import('./validateUsernames'));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('identifies ChessDojo and sends the token only to Lichess', async () => {
        mockLichess({});
        await validateUsernames(request);

        const [chesscom, lichess] = getMock.mock.calls.map(([, config]) => config.headers);
        expect(chesscom['User-Agent']).toContain('ChessDojo');
        expect(chesscom.Authorization).toBeUndefined();
        expect(lichess['User-Agent']).toContain('ChessDojo');
        expect(lichess.Authorization).toBe('Bearer test-token');
    });

    it('says the username was not found only when Lichess returns 404', async () => {
        mockLichess(httpError(404));
        await expect(validateUsernames(request)).rejects.toMatchObject({
            statusCode: 400,
            publicMessage: 'Unable to find Lichess username "lichessUser"',
        });
    });

    it.each([403, 429])(
        'says Lichess is not responding on a %d, without retrying',
        async (status) => {
            mockLichess(httpError(status));
            await expect(validateUsernames(request)).rejects.toMatchObject({
                statusCode: 503,
                publicMessage: expect.stringContaining('Lichess is not responding'),
            });
            expect(lichessCalls()).toHaveLength(1);
        },
    );

    it('retries a temporary failure', async () => {
        mockLichess(httpError(502), {});
        await validateUsernames(request);
        expect(lichessCalls()).toHaveLength(2);
    });

    it('continues without the token when Lichess rejects it', async () => {
        mockLichess(httpError(401), {});
        await validateUsernames(request);
        expect(lichessCalls()[1][1].headers.Authorization).toBeUndefined();
    });

    it('continues without the token when it cannot be loaded', async () => {
        getSecretMock.mockRejectedValue(new Error('no access'));
        mockLichess({});
        await validateUsernames(request);
        expect(lichessCalls()[0][1].headers.Authorization).toBeUndefined();
    });

    it('never puts the token in an error', async () => {
        const error = httpError(500);
        error.config = { headers: { Authorization: 'Bearer test-token' } } as never;
        mockLichess(error, error);
        const thrown = await validateUsernames(request).catch((err: unknown) => err);
        expect(JSON.stringify(thrown)).not.toContain('test-token');
        expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('test-token');
    });

    it.each([
        [{ disabled: true }, 'is disabled'],
        [{ tosViolation: true }, 'has a TOS violation'],
    ])('rejects accounts with %j', async (data, message) => {
        mockLichess(data);
        await expect(validateUsernames(request)).rejects.toMatchObject({
            publicMessage: expect.stringContaining(message),
        });
    });
});
