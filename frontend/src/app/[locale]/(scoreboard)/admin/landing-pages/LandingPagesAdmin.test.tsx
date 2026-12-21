import { LandingPageResultsResponse } from '@jackstenglein/chess-dojo-common/src/lead/admin';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LandingPagesAdmin } from './LandingPagesAdmin';

const api = vi.hoisted(() => ({ getAdminLandingPages: vi.fn() }));
vi.mock('@/api/userApi', () => api);
vi.mock('@/components/navigation/Link', () => ({
    Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
        <a href={href}>{children}</a>
    ),
}));

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

const data: LandingPageResultsResponse = {
    generatedAt: '2026-12-18T12:00:00Z',
    signups: {
        TACTICS_ASSESSMENT: [
            {
                email: 'guide@example.com',
                createdAt: '2026-12-18T10:00:00Z',
                source: 'youtube',
                details: { overall: 1400, opening: 1400 },
            },
        ],
        RUSH_DEMO: [
            {
                email: 'rush@example.com',
                createdAt: '2026-12-10T10:00:00Z',
                details: { bestScore: 21 },
                account: {
                    username: 'rushfan',
                    displayName: 'Rush Fan',
                    createdAt: '2026-12-11T10:00:00Z',
                    subscriptionStatus: 'SUBSCRIBED',
                    subscriptionTier: 'BASIC',
                },
            },
        ],
        LIVE_CLASS: [],
        WC_PREDICTION: [],
        WC_RESULTS: [],
    },
    tacticsRuns: [
        {
            visitorId: 'visitor-aaaaaaaa',
            runId: 'run-1',
            test: 'openings',
            rating: 1400,
            sd: 210,
            answers: [
                {
                    area: 'openings',
                    puzzleId: 'nVKXn',
                    rating: 986,
                    solverMoves: 2,
                    solved: false,
                    seconds: 4.7,
                    referenceSeconds: 6.5,
                },
            ],
            createdAt: '2026-12-18T09:55:00Z',
            solved: 0,
            total: 1,
            email: 'guide@example.com',
        },
    ],
};

describe('LandingPagesAdmin', () => {
    it('shows each page, the runs, a run’s puzzles and another page’s sign-ups', async () => {
        api.getAdminLandingPages.mockResolvedValue({ data });
        render(<LandingPagesAdmin />);

        expect(await screen.findByText('1 test runs · 1 this week')).toBeTruthy();
        expect(screen.getAllByText('Dojo Rush').length).toBeGreaterThan(0);

        fireEvent.click(await screen.findByText('guide@example.com'));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('nVKXn')).toBeTruthy();
        expect(within(dialog).getByText('Missed')).toBeTruthy();
        fireEvent.keyDown(dialog, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

        fireEvent.click(screen.getByRole('tab', { name: 'Dojo Rush' }));
        expect(await screen.findByText('rush@example.com')).toBeTruthy();
        expect(screen.getByText('bestScore: 21')).toBeTruthy();
        expect(screen.getByText('Rush Fan').getAttribute('href')).toBe('/profile/rushfan');
        expect(screen.getByText('Paid · Training Plan')).toBeTruthy();
        expect(screen.getAllByText('1 made an account · 1 subscribed').length).toBe(1);
    });
});
