import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    isSaleBannerForTier,
    isSaleBannerLive,
    SaleBanner,
} from '@jackstenglein/chess-dojo-common/src/saleBanner/api';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '../../../../messages/en.json';
import { DEFAULT_SALE_BANNER, SalesBanner } from './SalesBanner';

const api = vi.hoisted(() => ({
    getSaleBanner: vi.fn(),
    setSaleBanner: vi.fn(),
}));
vi.mock('@/api/saleBannerApi', () => api);
// The editor's date pickers need a localization provider; the dialog is not under test.
vi.mock('./SalesBannerEditor', () => ({
    SalesBannerEditor: () => <div data-testid='sale-banner-editor' />,
}));

const DURING_SALE = new Date('2026-12-05T12:00:00Z');

const saved: SaleBanner = {
    enabled: true,
    audience: 'free',
    paidTiers: [],
    message: 'Holiday sale: 30% off with code',
    code: 'HOLIDAY30',
    linkUrl: '/prices',
    linkLabel: 'See plans',
    dismissible: true,
    startsAt: '2026-12-01T00:00:00.000Z',
    endsAt: '2026-12-31T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    updatedBy: 'admin',
};

function renderBanner(isAdmin = false, tier = SubscriptionTier.Free) {
    return render(
        <NextIntlClientProvider locale='en' messages={messages}>
            <SalesBanner tier={tier} isAdmin={isAdmin} />
        </NextIntlClientProvider>,
    );
}

describe('isSaleBannerLive', () => {
    it('is live from the start up to the end, while enabled', () => {
        const b = {
            enabled: true,
            startsAt: DEFAULT_SALE_BANNER.startsAt,
            endsAt: DEFAULT_SALE_BANNER.endsAt,
        };
        expect(isSaleBannerLive(b, new Date(b.startsAt))).toBe(true);
        expect(isSaleBannerLive(b, new Date('2026-12-12T23:00:00-08:00'))).toBe(true);
        expect(isSaleBannerLive(b, new Date(Date.parse(b.startsAt) - 1))).toBe(false);
        expect(isSaleBannerLive(b, new Date(b.endsAt))).toBe(false);
        expect(isSaleBannerLive({ ...b, enabled: false }, DURING_SALE)).toBe(false);
    });
});

describe('isSaleBannerForTier', () => {
    it('matches free, paid (by tier) and all members', () => {
        const { Free, Basic, Lecture, GameReview } = SubscriptionTier;
        expect(isSaleBannerForTier({ audience: 'free', paidTiers: [] }, Free)).toBe(true);
        expect(isSaleBannerForTier({ audience: 'free', paidTiers: [] }, Basic)).toBe(false);
        expect(isSaleBannerForTier({ audience: 'all', paidTiers: [] }, GameReview)).toBe(true);
        expect(isSaleBannerForTier({ audience: 'paid', paidTiers: [] }, Free)).toBe(false);
        expect(isSaleBannerForTier({ audience: 'paid', paidTiers: [] }, Lecture)).toBe(true);
        const coreOnly = {
            audience: 'paid' as const,
            paidTiers: [SubscriptionTier.Basic as const],
        };
        expect(isSaleBannerForTier(coreOnly, Basic)).toBe(true);
        expect(isSaleBannerForTier(coreOnly, GameReview)).toBe(false);
    });
});

describe('SalesBanner', () => {
    afterEach(() => {
        cleanup();
        vi.useRealTimers();
        vi.clearAllMocks();
        localStorage.clear();
    });

    it('shows the World Championship sale when no banner was saved', async () => {
        vi.useFakeTimers({ now: DURING_SALE, toFake: ['Date'] });
        api.getSaleBanner.mockRejectedValue(new Error('not deployed'));
        renderBanner();
        const banner = await screen.findByTestId('sale-banner');
        expect(banner.textContent).toContain('25% off');
        expect(banner.textContent).toContain('WCC2026');
        expect(screen.getByRole('link').getAttribute('href')).toBe(
            'https://www.chessdojo.club/prices',
        );
    });

    it('shows the saved banner', async () => {
        vi.useFakeTimers({ now: DURING_SALE, toFake: ['Date'] });
        api.getSaleBanner.mockResolvedValue({ data: { banner: saved } });
        renderBanner();
        const banner = await screen.findByTestId('sale-banner');
        expect(banner.textContent).toContain('Holiday sale');
        expect(banner.textContent).toContain('HOLIDAY30');
        expect(screen.getByRole('link', { name: 'See plans' }).getAttribute('href')).toBe(
            '/prices',
        );
    });

    it('can be a plain message that members cannot close', async () => {
        vi.useFakeTimers({ now: DURING_SALE, toFake: ['Date'] });
        api.getSaleBanner.mockResolvedValue({
            data: {
                banner: { ...saved, code: '', linkUrl: '', linkLabel: '', dismissible: false },
            },
        });
        renderBanner();
        const banner = await screen.findByTestId('sale-banner');
        expect(banner.textContent).toContain('Holiday sale');
        expect(screen.queryByRole('link')).toBeNull();
        expect(screen.queryByText('HOLIDAY30')).toBeNull();
        expect(screen.queryByLabelText('Dismiss')).toBeNull();
    });

    it('stays hidden once dismissed', async () => {
        vi.useFakeTimers({ now: DURING_SALE, toFake: ['Date'] });
        api.getSaleBanner.mockResolvedValue({ data: { banner: null } });
        renderBanner();
        fireEvent.click(await screen.findByLabelText('Dismiss'));
        expect(screen.queryByTestId('sale-banner')).toBeNull();
        cleanup();
        renderBanner();
        await vi.waitFor(() => expect(api.getSaleBanner).toHaveBeenCalledTimes(2));
        expect(screen.queryByTestId('sale-banner')).toBeNull();
    });

    it('is hidden from members when turned off', async () => {
        vi.useFakeTimers({ now: DURING_SALE, toFake: ['Date'] });
        api.getSaleBanner.mockResolvedValue({ data: { banner: { ...saved, enabled: false } } });
        renderBanner();
        await vi.waitFor(() => expect(api.getSaleBanner).toHaveBeenCalled());
        expect(screen.queryByTestId('sale-banner')).toBeNull();
    });

    it('shows admins the banner when off, with its status and an edit button', async () => {
        vi.useFakeTimers({ now: DURING_SALE, toFake: ['Date'] });
        api.getSaleBanner.mockResolvedValue({ data: { banner: { ...saved, enabled: false } } });
        renderBanner(true);
        const banner = await screen.findByTestId('sale-banner');
        expect(banner.textContent).toContain('Hidden');
        expect(screen.queryByLabelText('Dismiss')).toBeNull();
        fireEvent.click(screen.getByTestId('sale-banner-edit'));
        expect(screen.getByTestId('sale-banner-editor')).toBeTruthy();
    });

    it('shows the banner only to the tiers it is for', async () => {
        vi.useFakeTimers({ now: DURING_SALE, toFake: ['Date'] });
        api.getSaleBanner.mockResolvedValue({
            data: { banner: { ...saved, audience: 'paid', paidTiers: [SubscriptionTier.Basic] } },
        });
        renderBanner(false, SubscriptionTier.Basic);
        expect(await screen.findByTestId('sale-banner')).toBeTruthy();
        cleanup();
        renderBanner(false, SubscriptionTier.Free);
        await vi.waitFor(() => expect(api.getSaleBanner).toHaveBeenCalledTimes(2));
        expect(screen.queryByTestId('sale-banner')).toBeNull();
    });
});
