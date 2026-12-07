import { Banner, BANNER_TYPE } from '@jackstenglein/chess-dojo-common/src/banner/api';
import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '~/messages/en.json';
import { AdminBannersPage } from './AdminBannersPage';

const api = vi.hoisted(() => ({
    listBanners: vi.fn(),
    deleteBanner: vi.fn(),
}));
vi.mock('@/api/bannerApi', () => api);
vi.mock('@/components/navigation/Link', () => ({
    Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
        <a href={href}>{children}</a>
    ),
}));
// The editor's date pickers need a localization provider; the dialog is not under test.
vi.mock('@/components/banner/BannerEditor', () => ({
    BannerEditor: () => null,
    newBannerFields: vi.fn(),
}));
vi.mock('@/loading/LoadingPage', () => ({ default: () => <div>loading</div> }));

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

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

function renderPage() {
    return render(
        <NextIntlClientProvider locale='en' messages={{ banner: messages.banner }}>
            <AdminBannersPage />
        </NextIntlClientProvider>,
    );
}

describe('AdminBannersPage', () => {
    it("shows each banner's views, clicks and closes, for members and visitors", async () => {
        api.listBanners.mockResolvedValue({
            data: {
                banners: [
                    banner({ id: 'sale', showToVisitors: true }),
                    banner({ id: 'quiet', dismissible: false }),
                ],
                stats: {
                    sale: {
                        views: 1240,
                        clicks: 310,
                        closes: 80,
                        visitorViews: 400,
                        visitorClicks: 12,
                        visitorCloses: 30,
                    },
                },
            },
        });
        renderPage();
        const [sale, quiet] = await screen.findAllByTestId('admin-banner-stats');
        expect(sale.textContent).toBe(
            'Members: seen by 1,240 · 310 clicked (25%) · 80 closed' +
                'Signed-out visitors: seen by 400 · 12 clicked (3%) · 30 closed',
        );
        // Nobody has seen it yet, it can't be closed, and visitors never see it.
        expect(quiet.textContent).toBe('Members: seen by 0 · 0 clicked');
    });
});
