import { afterEach, describe, expect, it } from 'vitest';
import {
    hasInternalTrafficCookie,
    internalTrafficParam,
    rememberInternalTraffic,
} from './internalTraffic';

afterEach(() => {
    document.cookie = 'ga_traffic=; path=/; max-age=0';
});

describe('hasInternalTrafficCookie', () => {
    it('matches only the staff value', () => {
        expect(hasInternalTrafficCookie('locale=en; ga_traffic=internal')).toBe(true);
        expect(hasInternalTrafficCookie('ga_traffic=external')).toBe(false);
        expect(hasInternalTrafficCookie('')).toBe(false);
    });
});

describe('rememberInternalTraffic', () => {
    it('stores the flag and then removes it', () => {
        rememberInternalTraffic(true);
        expect(hasInternalTrafficCookie()).toBe(true);
        expect(internalTrafficParam()).toEqual({ traffic_type: 'internal' });

        rememberInternalTraffic(false);
        expect(hasInternalTrafficCookie()).toBe(false);
        expect(internalTrafficParam()).toBeUndefined();
    });
});
