import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, screen, waitFor } from '@testing-library/react';
import { forwardRef, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotReadyPanel } from './NotReadyPanel';

const auth = vi.hoisted(() => ({
    user: undefined as { username?: string } | undefined,
    status: 'Unauthenticated',
}));

const getYearReview = vi.hoisted(() => vi.fn());

vi.mock('@/auth/Auth', () => ({
    AuthStatus: {
        Loading: 'Loading',
        Authenticated: 'Authenticated',
        Unauthenticated: 'Unauthenticated',
    },
    useAuth: () => auth,
}));

vi.mock('@/api/yearReviewApi', () => ({
    getYearReview: (...args: unknown[]): unknown => getYearReview(...args) as unknown,
}));

vi.mock('@/components/navigation/Link', () => ({
    Link: forwardRef<HTMLAnchorElement, { href?: string; children?: ReactNode }>(function TestLink(
        { href, children },
        ref,
    ) {
        return (
            <a ref={ref} href={href}>
                {children}
            </a>
        );
    }),
}));

vi.mock('@/components/landing/fonts', () => ({
    anton: { style: { fontFamily: 'Anton' } },
    barlow: { style: { fontFamily: 'Barlow' } },
    barlowCondensed: { style: { fontFamily: 'Barlow Condensed' } },
}));

describe('NotReadyPanel', () => {
    beforeEach(() => {
        auth.user = undefined;
        auth.status = 'Unauthenticated';
        getYearReview.mockReset();
    });

    afterEach(() => {
        cleanup();
    });

    it('offers the owner their newest earlier postmortem', async () => {
        auth.user = { username: 'ada' };
        auth.status = 'Authenticated';
        getYearReview.mockImplementation((_username: string, year: string) =>
            year === '2025' ? Promise.resolve({ data: {} }) : Promise.reject(new Error('missing')),
        );
        renderWithIntl(<NotReadyPanel username='ada' year='2026' />);
        const link = await screen.findByRole('link', { name: 'Open your 2025 postmortem' });
        expect(link).toHaveAttribute('href', '/profile/ada/postmortem/2025');
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('does not call the earlier year yours when the viewer is someone else', async () => {
        auth.user = { username: 'grace' };
        auth.status = 'Authenticated';
        getYearReview.mockResolvedValue({ data: {} });
        renderWithIntl(<NotReadyPanel username='ada' year='2026' />);
        const link = await screen.findByRole('link', { name: 'Open the 2025 postmortem' });
        expect(link).toHaveAttribute('href', '/profile/ada/postmortem/2025');
    });

    it('has no button when no earlier year exists', async () => {
        getYearReview.mockRejectedValue(new Error('missing'));
        renderWithIntl(<NotReadyPanel username='ada' year='2026' />);
        await waitFor(() => expect(getYearReview).toHaveBeenCalled());
        await waitFor(() => expect(getYearReview.mock.calls.length).toBeGreaterThan(1));
        expect(screen.queryByRole('link')).not.toBeInTheDocument();
        expect(
            screen.getByRole('heading', { name: 'The 2026 postmortem is not ready yet' }),
        ).toBeVisible();
    });
});
