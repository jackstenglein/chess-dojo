import { AuthStatus } from '@/auth/Auth';
import {
    SubscriptionStatus,
    SubscriptionTier,
    User,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JanuaryBanner } from './JanuaryBanner';

const mocks = vi.hoisted(() => ({
    now: undefined as Date | undefined,
    auth: {},
    pathname: '/',
    track: vi.fn(),
}));

vi.mock('@/auth/Auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useAuth: () => mocks.auth,
}));
vi.mock('@/components/landing/fonts', () => {
    const font = { style: { fontFamily: 'test-font' } };
    return { anton: font, barlow: font, barlowCondensed: font };
});
vi.mock('@/i18n/navigation', () => ({ usePathname: () => mocks.pathname }));
vi.mock('./useJanuaryNow', () => ({ useJanuaryNow: () => mocks.now }));
vi.mock('./track', () => ({ trackJanuary: mocks.track }));
vi.mock('@/components/navigation/Link', () => ({
    Link: ({
        href,
        children,
        onClick,
    }: {
        href: string;
        children: ReactNode;
        onClick: () => void;
    }) => (
        <a href={href} onClick={onClick}>
            {children}
        </a>
    ),
}));

const visitor = { status: AuthStatus.Unauthenticated };
const signupOpen = new Date('2026-12-28T20:00:00.000Z');

function memberFromBefore(): { status: string; user: User } {
    return {
        status: AuthStatus.Authenticated,
        user: {
            subscriptionStatus: SubscriptionStatus.Subscribed,
            subscriptionTier: SubscriptionTier.Basic,
            createdAt: '2026-06-01T00:00:00.000Z',
        } as User,
    };
}

describe('JanuaryBanner', () => {
    beforeEach(() => {
        mocks.pathname = '/';
        mocks.auth = visitor;
        mocks.now = signupOpen;
    });

    afterEach(() => {
        // Closing is remembered by day, so each test closes on a day of its own.
        cleanup();
        vi.clearAllMocks();
        window.localStorage.clear();
    });

    it('tells a visitor February is free and links to the offer', () => {
        render(<JanuaryBanner />);

        const banner = screen.getByTestId('january-banner');
        expect(banner).toHaveTextContent('Train free in January.');
        expect(banner).toHaveTextContent('premium Dojo plan free for February');
        expect(banner).toHaveTextContent('Workshops and Sensei Review included');
        expect(banner).toHaveTextContent('Join by January 7');
        const link = screen.getByRole('link', { name: 'See the offer' });
        expect(link).toHaveAttribute('href', '/live-classes');
        expect(mocks.track).toHaveBeenCalledWith('view', {
            placement: 'site_banner',
            audience: 'newcomer',
        });

        fireEvent.click(link);
        expect(mocks.track).toHaveBeenCalledWith('cta', {
            placement: 'site_banner',
            audience: 'newcomer',
            action: 'see_offer',
        });
    });

    it('points at the plans when it is already on the offer page', () => {
        mocks.pathname = '/live-classes';
        render(<JanuaryBanner />);
        expect(screen.getByRole('link', { name: 'See the offer' })).toHaveAttribute(
            'href',
            '/live-classes#join',
        );
    });

    it('stays closed for the day once closed', () => {
        mocks.now = new Date('2026-12-29T20:00:00.000Z');
        const { unmount } = render(<JanuaryBanner />);
        fireEvent.click(screen.getByRole('button', { name: 'Close the January banner' }));
        expect(screen.queryByTestId('january-banner')).toBeNull();

        unmount();
        render(<JanuaryBanner />);
        expect(screen.queryByTestId('january-banner')).toBeNull();
    });

    it('shows nothing while sign-in is being checked or the time is unknown', () => {
        mocks.auth = { status: AuthStatus.Loading };
        const loading = render(<JanuaryBanner />);
        expect(loading.container).toBeEmptyDOMElement();
        loading.unmount();

        mocks.auth = visitor;
        mocks.now = undefined;
        const { container } = render(<JanuaryBanner />);
        expect(container).toBeEmptyDOMElement();
    });

    it('goes away for visitors once signups close', () => {
        mocks.now = new Date('2027-01-08T20:00:00.000Z');
        const { container } = render(<JanuaryBanner />);
        expect(container).toBeEmptyDOMElement();
        expect(mocks.track).not.toHaveBeenCalled();
    });

    it('gives a member from before the cohort the upgrade until January ends', () => {
        mocks.auth = memberFromBefore();
        mocks.now = new Date('2027-01-20T20:00:00.000Z');
        render(<JanuaryBanner />);
        const banner = screen.getByTestId('january-banner');
        expect(banner).toHaveTextContent('15 hours of Dojo Work');
        expect(banner).toHaveTextContent('50% off for 3 months');
    });
});
