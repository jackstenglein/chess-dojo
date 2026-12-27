import { afterEach, describe, expect, it, vi } from 'vitest';
import { getGaCheckoutIds, queryIndicatesGaDebug, rememberGaDebug } from './gaSession';

afterEach(() => {
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
    vi.unstubAllGlobals();
});

describe('queryIndicatesGaDebug', () => {
    it('matches the QA campaign and an explicit debug flag', () => {
        expect(queryIndicatesGaDebug('?utm_source=test&utm_medium=qa')).toBe(true);
        expect(queryIndicatesGaDebug('debug_mode=true')).toBe(true);
        expect(queryIndicatesGaDebug('?utm_medium=cpc')).toBe(false);
    });
});

describe('rememberGaDebug', () => {
    it('keeps the flag after the query string is gone', () => {
        rememberGaDebug('?utm_medium=qa&utm_source=test');
        window.history.replaceState(null, '', '/class');
        expect(sessionStorage.getItem('ga.debug')).toBe('1');
    });
});

describe('getGaCheckoutIds', () => {
    it('reads the client and session ids from gtag', async () => {
        rememberGaDebug('?debug_mode=1');
        vi.stubGlobal(
            'gtag',
            (
                _command: string,
                _id: string,
                field: string,
                callback: (value: string | number) => void,
            ) => {
                if (field === 'client_id') {
                    callback('111.222');
                }
                if (field === 'session_id') {
                    callback(1700000000);
                }
            },
        );

        await expect(getGaCheckoutIds()).resolves.toEqual({
            gaClientId: '111.222',
            gaSessionId: '1700000000',
            gaDebug: true,
        });
    });

    it('continues when gtag never answers', async () => {
        vi.stubGlobal('gtag', () => undefined);

        await expect(getGaCheckoutIds(0)).resolves.toEqual({ gaDebug: false });
    });

    it('ignores a client id that is not the browser format', async () => {
        vi.stubGlobal(
            'gtag',
            (
                _command: string,
                _id: string,
                field: string,
                callback: (value: string | number) => void,
            ) => {
                callback(field === 'client_id' ? 'chess_dojo_backend' : 'nope');
            },
        );

        await expect(getGaCheckoutIds()).resolves.toEqual({ gaDebug: false });
    });
});
