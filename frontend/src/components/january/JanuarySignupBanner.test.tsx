import {
    SubscriptionStatus,
    SubscriptionTier,
    User,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JanuarySignupBanner } from './JanuarySignupBanner';

const mocks = vi.hoisted(() => ({
    now: undefined as Date | undefined,
    user: undefined as User | undefined,
    track: vi.fn(),
}));

vi.mock('./useJanuaryNow', () => ({ useJanuaryNow: () => mocks.now }));
vi.mock('./useJanuaryUser', () => ({ useJanuaryUser: () => mocks.user }));
vi.mock('./track', () => ({ trackJanuary: mocks.track }));

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    mocks.user = undefined;
});

const signupOpen = new Date('2026-12-28T20:00:00.000Z');

function newAccount(): User {
    return {
        createdAt: '2026-12-28T00:00:00.000Z',
    } as User;
}

function member(): User {
    return {
        subscriptionStatus: SubscriptionStatus.Subscribed,
        subscriptionTier: SubscriptionTier.Basic,
        createdAt: '2026-06-01T00:00:00.000Z',
    } as User;
}

describe('JanuarySignupBanner', () => {
    it('tells a new account about the January Core offer', () => {
        mocks.now = signupOpen;
        mocks.user = newAccount();
        render(<JanuarySignupBanner />);

        const banner = screen.getByTestId('january-signup-banner');
        expect(banner).toHaveTextContent('Join Core before January 10.');
        expect(banner).toHaveTextContent('Core is free in February');
        expect(banner).toHaveTextContent('premium plans at 50% off');
        expect(mocks.track).toHaveBeenCalledWith('view', {
            placement: 'signup_pricing',
            audience: 'newcomer',
        });
    });

    it('shows nothing until the time is known', () => {
        mocks.now = undefined;
        mocks.user = newAccount();
        const { container } = render(<JanuarySignupBanner />);
        expect(container).toBeEmptyDOMElement();
        expect(mocks.track).not.toHaveBeenCalled();
    });

    it('shows nothing once Core signups have closed', () => {
        mocks.now = new Date('2027-01-10T20:00:00.000Z');
        mocks.user = newAccount();
        const { container } = render(<JanuarySignupBanner />);
        expect(container).toBeEmptyDOMElement();
    });

    it('shows nothing to a member who already has a plan', () => {
        mocks.now = signupOpen;
        mocks.user = member();
        const { container } = render(<JanuarySignupBanner />);
        expect(container).toBeEmptyDOMElement();
    });
});
