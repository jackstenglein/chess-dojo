import { afterEach, describe, expect, it } from 'vitest';
import {
    isNewAccount,
    rememberSocialProvider,
    signupMethodFor,
    takeSocialProvider,
} from './authAnalytics';

afterEach(() => {
    sessionStorage.clear();
});

describe('takeSocialProvider', () => {
    it('returns the provider saved for this tab, once', () => {
        rememberSocialProvider('Apple');

        expect(takeSocialProvider()).toBe('Apple');
        expect(takeSocialProvider()).toBeUndefined();
    });

    it('ignores a value that is not a provider', () => {
        sessionStorage.setItem('auth.pendingProvider', 'email');
        expect(takeSocialProvider()).toBeUndefined();
    });
});

describe('isNewAccount', () => {
    const now = Date.parse('2026-12-01T15:00:00.000Z');

    it('treats a profile created during the redirect as new', () => {
        expect(isNewAccount('2026-12-01T14:59:30.000Z', now)).toBe(true);
        expect(isNewAccount('2026-12-01T14:00:00.000Z', now)).toBe(false);
        expect(isNewAccount(undefined, now)).toBe(false);
    });
});

describe('signupMethodFor', () => {
    it('uses the signup method names', () => {
        expect(signupMethodFor('Google')).toBe('google');
        expect(signupMethodFor('Apple')).toBe('apple');
    });
});
