import { describe, expect, it } from 'vitest';
import { accountsByEmail, emailKey } from './accounts';

describe('accountsByEmail', () => {
    it('matches emails without case and prefers the paying, then the newest, account', () => {
        const accounts = accountsByEmail([
            {
                username: 'old',
                email: 'Kostya@Example.com ',
                createdAt: '2025-01-01',
                subscriptionStatus: 'NOT_SUBSCRIBED',
            },
            {
                username: 'paid',
                email: 'kostya@example.com',
                createdAt: '2024-01-01',
                subscriptionStatus: 'SUBSCRIBED',
                subscriptionTier: 'BASIC',
            },
            {
                username: 'a',
                email: 'a@example.com',
                createdAt: '2025-01-01',
                subscriptionStatus: '',
            },
            {
                username: 'b',
                email: 'A@example.com',
                createdAt: '2026-01-01',
                subscriptionStatus: '',
            },
            { username: 'none', subscriptionStatus: 'SUBSCRIBED' },
        ]);
        expect(accounts.get(emailKey(' KOSTYA@example.com'))?.username).toBe('paid');
        expect(accounts.get('a@example.com')).toEqual({
            username: 'b',
            createdAt: '2026-01-01',
            subscriptionStatus: 'NOT_SUBSCRIBED',
        });
        expect(accounts.size).toBe(2);
    });
});
