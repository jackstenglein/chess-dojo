import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useOnSubscribe } from './useOnSubscribe';

const mocks = vi.hoisted(() => ({ search: '', checkout: vi.fn() }));

vi.mock('@/analytics/events', () => ({
    EventType: {},
    trackEvent: vi.fn(),
    getAttribution: () => ({}),
}));
vi.mock('@/analytics/gaSession', () => ({ getGaCheckoutIds: () => Promise.resolve({}) }));
vi.mock('@/analytics/meta', () => ({ metaInitiateCheckout: vi.fn() }));
vi.mock('@/api/paymentApi', () => ({
    subscriptionCheckout: mocks.checkout,
    subscriptionManage: vi.fn(),
}));
vi.mock('@/auth/Auth', () => ({ useAuth: () => ({ user: { username: 'test' } }) }));
vi.mock('@/hooks/useNextSearchParams', () => ({
    useNextSearchParams: () => ({ searchParams: new URLSearchParams(mocks.search) }),
}));
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ push: vi.fn() }) }));

beforeEach(() => {
    mocks.checkout.mockReset();
    mocks.checkout.mockReturnValue(new Promise(() => undefined));
});

describe('useOnSubscribe checkout return', () => {
    it.each([
        ['', ''],
        ['redirect=/games/1', '/games/1'],
        ['redirectUri=%2Fdaily', '/profile?redirectUri=%2Fdaily'],
    ])('with "%s" returns to "%s"', async (search, expected) => {
        mocks.search = search;
        const { result } = renderHook(() => useOnSubscribe());
        act(() =>
            result.current.onSubscribe(SubscriptionTier.Basic, 'month', {
                currency: 'USD',
                value: 1,
            }),
        );
        await waitFor(() =>
            expect(mocks.checkout).toHaveBeenCalledWith(
                '',
                expect.objectContaining({ successUrl: expected, cancelUrl: expected }),
            ),
        );
    });

    it('returns to the course page when checkout starts from a purchase option', async () => {
        mocks.search = '';
        const { result } = renderHook(() => useOnSubscribe('/courses/OPENING/french'));
        act(() =>
            result.current.onSubscribe(SubscriptionTier.Basic, 'year', {
                currency: 'USD',
                value: 12,
            }),
        );
        await waitFor(() =>
            expect(mocks.checkout).toHaveBeenCalledWith(
                '',
                expect.objectContaining({
                    successUrl: '/courses/OPENING/french',
                    cancelUrl: '/courses/OPENING/french',
                }),
            ),
        );
    });
});
