import { AuthStatus } from '@/auth/Auth';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TopBanners } from './TopBanners';

const auth = vi.hoisted(() => ({ value: {} }));
vi.mock('@/auth/Auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useAuth: () => auth.value,
}));
const pathname = vi.hoisted(() => ({ value: '/prices' }));
vi.mock('@/i18n/navigation', () => ({ usePathname: () => pathname.value }));
vi.mock('@/database/user', () => ({
    isFree: (user: { free?: boolean }) => !!user.free,
}));
vi.mock('@/components/january/JanuaryBanner', () => ({ JanuaryBanner: () => null }));
// Shows who the banners are for, instead of loading them.
vi.mock('./SiteBanners', () => ({
    SiteBanners: (props: object) => <div data-testid='site-banners'>{JSON.stringify(props)}</div>,
}));

describe('TopBanners', () => {
    afterEach(() => {
        cleanup();
        pathname.value = '/prices';
    });

    it('shows nothing while sign-in is being checked', () => {
        auth.value = { status: AuthStatus.Loading };
        render(<TopBanners />);
        expect(screen.queryByTestId('site-banners')).toBeNull();
    });

    it('shows signed-out visitors the banners for visitors', () => {
        auth.value = { status: AuthStatus.Unauthenticated };
        render(<TopBanners />);
        expect(JSON.parse(screen.getByTestId('site-banners').textContent)).toEqual({
            visitor: true,
        });
    });

    it('shows no banners on Daily Mix to visitors, but does to members', () => {
        pathname.value = '/daily-mix';
        auth.value = { status: AuthStatus.Unauthenticated };
        render(<TopBanners />);
        expect(screen.queryByTestId('site-banners')).toBeNull();
        cleanup();

        auth.value = { status: AuthStatus.Authenticated, user: { free: true, isAdmin: false } };
        render(<TopBanners />);
        expect(screen.queryByTestId('site-banners')).not.toBeNull();
    });

    it('shows a free member the banners for free members', () => {
        auth.value = { status: AuthStatus.Authenticated, user: { free: true, isAdmin: false } };
        render(<TopBanners />);
        expect(JSON.parse(screen.getByTestId('site-banners').textContent)).toEqual({
            tier: SubscriptionTier.Free,
            isAdmin: false,
        });
    });

    it('shows a paid admin the banners for their tier, with editing', () => {
        auth.value = {
            status: AuthStatus.Authenticated,
            user: { free: false, isAdmin: true, subscriptionTier: SubscriptionTier.Lecture },
        };
        render(<TopBanners />);
        expect(JSON.parse(screen.getByTestId('site-banners').textContent)).toEqual({
            tier: SubscriptionTier.Lecture,
            isAdmin: true,
        });
    });

    it('lets a junior admin edit the banners', () => {
        auth.value = {
            status: AuthStatus.Authenticated,
            user: { free: true, isAdmin: false, isJuniorAdmin: true },
        };
        render(<TopBanners />);
        expect(JSON.parse(screen.getByTestId('site-banners').textContent)).toMatchObject({
            isAdmin: true,
        });
    });
});
