import {
    Banner,
    BANNER_TYPE,
    bannersForMember,
    bannersForVisitors,
    isBannerForTier,
    isBannerLive,
} from '@jackstenglein/chess-dojo-common/src/banner/api';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '../../../messages/en.json';
import { DEFAULT_BANNER, SiteBanners } from './SiteBanners';

const api = vi.hoisted(() => ({
    listBanners: vi.fn(),
    listPublicBanners: vi.fn(),
    createBanner: vi.fn(),
    updateBanner: vi.fn(),
    deleteBanner: vi.fn(),
}));
vi.mock('@/api/bannerApi', () => api);
// The editor's date pickers need a localization provider; the dialog is not under test.
vi.mock('./BannerEditor', () => ({
    BannerEditor: () => <div data-testid='banner-editor' />,
}));

const NOW = new Date('2026-12-05T12:00:00Z');

function banner(fields: Partial<Banner>): Banner {
    return {
        type: BANNER_TYPE,
        id: 'b1',
        enabled: true,
        audience: 'free',
        paidTiers: [],
        message: 'Holiday sale: 30% off with code',
        code: 'HOLIDAY30',
        linkUrl: '/prices',
        linkLabel: 'See plans',
        dismissible: true,
        reappearsDaily: false,
        showToVisitors: false,
        color: 'orange',
        startsAt: '2026-12-01T00:00:00.000Z',
        endsAt: '2026-12-31T00:00:00.000Z',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        updatedBy: 'admin',
        ...fields,
    };
}

function renderBanners(tier = SubscriptionTier.Free, isAdmin = false) {
    return render(
        <NextIntlClientProvider locale='en' messages={messages}>
            <SiteBanners tier={tier} isAdmin={isAdmin} />
        </NextIntlClientProvider>,
    );
}

describe('banner rules', () => {
    it('is live from the start up to the end, while enabled', () => {
        const b = banner({});
        expect(isBannerLive(b, NOW)).toBe(true);
        expect(isBannerLive(b, new Date(b.endsAt))).toBe(false);
        expect(isBannerLive(b, new Date(Date.parse(b.startsAt) - 1))).toBe(false);
        expect(isBannerLive({ ...b, enabled: false }, NOW)).toBe(false);
        const wcc = { ...DEFAULT_BANNER };
        expect(isBannerLive(wcc, new Date('2026-12-12T23:00:00-08:00'))).toBe(true);
        expect(isBannerLive(wcc, new Date('2026-12-13T00:00:01-08:00'))).toBe(false);
    });

    it('matches free, paid (by tier) and all members', () => {
        const { Free, Basic, Lecture, GameReview } = SubscriptionTier;
        expect(isBannerForTier({ audience: 'free', paidTiers: [] }, Free)).toBe(true);
        expect(isBannerForTier({ audience: 'free', paidTiers: [] }, Basic)).toBe(false);
        expect(isBannerForTier({ audience: 'all', paidTiers: [] }, GameReview)).toBe(true);
        expect(isBannerForTier({ audience: 'paid', paidTiers: [] }, Free)).toBe(false);
        expect(isBannerForTier({ audience: 'paid', paidTiers: [] }, Lecture)).toBe(true);
        const coreOnly = {
            audience: 'paid' as const,
            paidTiers: [SubscriptionTier.Basic as const],
        };
        expect(isBannerForTier(coreOnly, Basic)).toBe(true);
        expect(isBannerForTier(coreOnly, GameReview)).toBe(false);
    });

    it('stacks a member’s banners newest first, each in a different color', () => {
        const older = banner({ id: 'older', audience: 'all', color: 'orange' });
        const newer = banner({ id: 'newer', startsAt: '2026-12-03T00:00:00.000Z' });
        const forCore = banner({
            id: 'core',
            audience: 'paid',
            paidTiers: [SubscriptionTier.Basic],
        });
        const shown = bannersForMember([older, newer, forCore], SubscriptionTier.Free, NOW);
        expect(shown.map((b) => b.id)).toEqual(['newer', 'older']);
        expect(shown.map((b) => b.color)).toEqual(['orange', 'blue']);
    });
});

describe('banners for visitors', () => {
    it('shows signed-out visitors only the live banners marked for them', () => {
        const forVisitors = banner({ id: 'visitors', showToVisitors: true });
        const membersOnly = banner({ id: 'members' });
        const ended = banner({
            id: 'ended',
            showToVisitors: true,
            endsAt: '2026-12-02T00:00:00.000Z',
        });
        expect(bannersForVisitors([forVisitors, membersOnly, ended], NOW).map((b) => b.id)).toEqual(
            ['visitors'],
        );
    });
});

describe('SiteBanners', () => {
    afterEach(() => {
        cleanup();
        vi.useRealTimers();
        vi.clearAllMocks();
        localStorage.clear();
    });

    it('shows the World Championship sale when banners cannot be loaded', async () => {
        vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
        api.listBanners.mockRejectedValue(new Error('not deployed'));
        renderBanners();
        const strip = await screen.findByTestId('banner');
        expect(strip.textContent).toContain('25% off');
        expect(strip.textContent).toContain('WCC2026');
        expect(within(strip).getByRole('link').getAttribute('href')).toBe(
            'https://www.chessdojo.club/prices',
        );
    });

    it('shows nothing when no banner is live', async () => {
        vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
        api.listBanners.mockResolvedValue({ data: { banners: [] } });
        renderBanners();
        await vi.waitFor(() => expect(api.listBanners).toHaveBeenCalled());
        expect(screen.queryByTestId('banners')).toBeNull();
    });

    it('stacks every live banner for the member', async () => {
        vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
        api.listBanners.mockResolvedValue({
            data: {
                banners: [
                    banner({ id: 'a', message: 'First', audience: 'all' }),
                    banner({ id: 'b', message: 'Second', code: '', linkUrl: '', linkLabel: '' }),
                    banner({ id: 'c', message: 'Core only', audience: 'paid' }),
                ],
            },
        });
        renderBanners();
        const strips = await screen.findAllByTestId('banner');
        expect(strips.map((s) => s.textContent)).toEqual([
            expect.stringContaining('First'),
            expect.stringContaining('Second'),
        ]);
    });

    it('lets members close a banner that allows it, and keeps it closed', async () => {
        vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
        api.listBanners.mockResolvedValue({ data: { banners: [banner({})] } });
        renderBanners();
        fireEvent.click(await screen.findByLabelText('Dismiss'));
        expect(screen.queryByTestId('banner')).toBeNull();
        cleanup();
        renderBanners();
        await vi.waitFor(() => expect(api.listBanners).toHaveBeenCalledTimes(2));
        expect(screen.queryByTestId('banner')).toBeNull();
    });

    it('brings back a daily banner 24 hours after it was closed', async () => {
        vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
        api.listBanners.mockResolvedValue({
            data: { banners: [banner({ reappearsDaily: true })] },
        });
        renderBanners();
        fireEvent.click(await screen.findByLabelText('Dismiss'));
        expect(screen.queryByTestId('banner')).toBeNull();

        cleanup();
        vi.setSystemTime(NOW.getTime() + 23 * 60 * 60 * 1000);
        renderBanners();
        await vi.waitFor(() => expect(api.listBanners).toHaveBeenCalledTimes(2));
        expect(screen.queryByTestId('banner')).toBeNull();

        cleanup();
        vi.setSystemTime(NOW.getTime() + 24 * 60 * 60 * 1000);
        renderBanners();
        expect(await screen.findByTestId('banner')).toBeTruthy();
    });

    it('has no close button when members cannot close it', async () => {
        vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
        api.listBanners.mockResolvedValue({
            data: { banners: [banner({ dismissible: false, code: '', linkUrl: '' })] },
        });
        renderBanners();
        const strip = await screen.findByTestId('banner');
        expect(within(strip).queryByRole('link')).toBeNull();
        expect(screen.queryByLabelText('Dismiss')).toBeNull();
    });

    it('shows visitors the public banners, which they can close', async () => {
        vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
        api.listPublicBanners.mockResolvedValue({
            data: { banners: [banner({ showToVisitors: true })] },
        });
        render(
            <NextIntlClientProvider locale='en' messages={messages}>
                <SiteBanners visitor />
            </NextIntlClientProvider>,
        );
        const strip = await screen.findByTestId('banner');
        expect(strip.textContent).toContain('HOLIDAY30');
        expect(api.listBanners).not.toHaveBeenCalled();
        expect(screen.queryByTestId('banner-edit')).toBeNull();
        fireEvent.click(screen.getByLabelText('Dismiss'));
        expect(screen.queryByTestId('banner')).toBeNull();
    });

    it('shows visitors nothing when the public banners cannot be loaded', async () => {
        api.listPublicBanners.mockRejectedValue(new Error('offline'));
        render(
            <NextIntlClientProvider locale='en' messages={messages}>
                <SiteBanners visitor />
            </NextIntlClientProvider>,
        );
        await vi.waitFor(() => expect(api.listPublicBanners).toHaveBeenCalled());
        expect(screen.queryByTestId('banners')).toBeNull();
    });

    it('gives admins a pencil to edit the banner they see', async () => {
        vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
        api.listBanners.mockResolvedValue({ data: { banners: [banner({ audience: 'all' })] } });
        renderBanners(SubscriptionTier.GameReview, true);
        fireEvent.click(await screen.findByTestId('banner-edit'));
        expect(screen.getByTestId('banner-editor')).toBeTruthy();
        expect(screen.queryByLabelText('Dismiss')).toBeNull();
    });
});
