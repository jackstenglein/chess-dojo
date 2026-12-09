import { RatingSystem } from '@jackstenglein/chess-dojo-common/src/database/ratingSystem';
import { APIGatewayProxyEventV2 } from 'aws-lambda';
import { describe, expect, it } from 'vitest';
import { gunzipSync } from 'zlib';
import {
    displayStatus,
    IMPORT_LOCK_MS,
    jsonResponse,
    REFRESH_AFTER_MS,
    RETRY_AFTER_ERROR_MS,
    shouldStartImport,
    visibleAccountName,
} from './handlers';
import { StoredAccount } from './storage';

const NOW = Date.parse('2026-12-06T12:00:00Z');

function account(overrides: Partial<StoredAccount> = {}): StoredAccount {
    return {
        version: 1,
        platform: RatingSystem.Lichess,
        username: 'me',
        results: [],
        cursor: 0,
        complete: true,
        updatedAt: new Date(NOW - 60_000).toISOString(),
        ...overrides,
    };
}

describe('shouldStartImport', () => {
    it('imports accounts never imported or not finished', () => {
        expect(shouldStartImport(undefined, {}, NOW)).toBe(true);
        expect(shouldStartImport(account({ complete: false }), {}, NOW)).toBe(true);
    });

    it('refreshes only stale results', () => {
        expect(shouldStartImport(account(), {}, NOW)).toBe(false);
        const stale = new Date(NOW - REFRESH_AFTER_MS).toISOString();
        expect(shouldStartImport(account({ updatedAt: stale }), {}, NOW)).toBe(true);
    });

    it('waits for a running import, unless it is dead', () => {
        expect(shouldStartImport(undefined, { importingSince: NOW - 1000 }, NOW)).toBe(false);
        expect(shouldStartImport(undefined, { importingSince: NOW - IMPORT_LOCK_MS }, NOW)).toBe(
            true,
        );
    });

    it('waits after a failed import', () => {
        expect(shouldStartImport(undefined, { lastErrorAt: NOW - 1000 }, NOW)).toBe(false);
        expect(shouldStartImport(undefined, { lastErrorAt: NOW - RETRY_AFTER_ERROR_MS }, NOW)).toBe(
            true,
        );
    });
});

describe('displayStatus', () => {
    it('reports importing, ready and error', () => {
        expect(displayStatus(account(), {}, true)).toBe('importing');
        expect(displayStatus(account(), { lastError: 'rate limited' }, false)).toBe('ready');
        expect(displayStatus(account({ complete: false }), { lastError: 'x' }, false)).toBe(
            'error',
        );
        expect(displayStatus(undefined, { lastError: 'x' }, false)).toBe('error');
    });
});

describe('visibleAccountName', () => {
    it('shows linked accounts, and hidden ones only to their owner', () => {
        expect(visibleAccountName({ username: ' Me ' }, 'a', 'b')).toBe('Me');
        expect(
            visibleAccountName({ username: 'Me', hideUsername: true }, 'a', 'b'),
        ).toBeUndefined();
        expect(visibleAccountName({ username: 'Me', hideUsername: true }, 'b', 'b')).toBe('Me');
        expect(visibleAccountName({ username: '' }, 'b', 'b')).toBeUndefined();
        expect(visibleAccountName(undefined, 'b', 'b')).toBeUndefined();
    });
});

describe('jsonResponse', () => {
    const value = { platforms: [] };
    it('gzips when the client accepts it', () => {
        const event = { headers: { 'accept-encoding': 'gzip, deflate, br' } };
        const resp = jsonResponse(event as unknown as APIGatewayProxyEventV2, value);
        if (typeof resp === 'string') throw new Error('unexpected string response');
        expect(resp.headers?.['Content-Encoding']).toBe('gzip');
        const body = gunzipSync(Buffer.from(resp.body ?? '', 'base64')).toString('utf8');
        expect(JSON.parse(body)).toEqual(value);
    });

    it('sends plain JSON otherwise', () => {
        const resp = jsonResponse({ headers: {} } as unknown as APIGatewayProxyEventV2, value);
        if (typeof resp === 'string') throw new Error('unexpected string response');
        expect(resp.headers?.['Content-Encoding']).toBeUndefined();
        expect(JSON.parse(resp.body ?? '')).toEqual(value);
    });
});
