import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Entries the mocked API returns, and whether the card has already requested them.
const mocks = vi.hoisted(() => ({ entries: [] as unknown[], sent: true }));

vi.mock('@/auth/Auth', () => ({
    useAuth: () => ({ user: { dojoCohort: '1300-1400' } }),
}));

vi.mock('@/api/Api', () => ({
    useApi: () => ({
        listNewsfeed: vi.fn(() =>
            Promise.resolve({ data: { entries: mocks.entries, lastKeys: {} } }),
        ),
    }),
}));

vi.mock('@/api/Request', () => ({
    useRequest: () => ({
        isSent: () => mocks.sent,
        isLoading: () => false,
        onStart: () => {
            mocks.sent = true;
        },
        onSuccess: vi.fn(),
        onFailure: vi.fn(),
        reset: vi.fn(),
    }),
}));

vi.mock('@/components/newsfeed/NewsfeedItem', () => ({
    isRestDayEntry: (entry: { requirementId: string }) => entry.requirementId === 'RestDay',
    isNegativeEntry: () => false,
}));

vi.mock('@/components/newsfeed/CompactNewsfeedItem', () => ({
    CompactNewsfeedItem: ({ entry }: { entry: { id: string } }) => (
        <div data-testid={`newsfeed-item-${entry.id}`}>Mock Entry</div>
    ),
}));

import { NewsfeedCard } from './NewsfeedCard';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const messages = require('../../../../messages/en.json') as Record<string, unknown>;

function renderWithIntl(ui: React.ReactElement) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { NextIntlClientProvider } = require('next-intl') as {
        NextIntlClientProvider: React.FC<{
            locale: string;
            messages: Record<string, unknown>;
            children: React.ReactNode;
        }>;
    };
    return render(
        <NextIntlClientProvider locale='en' messages={messages}>
            {ui}
        </NextIntlClientProvider>,
    );
}

describe('NewsfeedCard', () => {
    afterEach(() => {
        cleanup();
        mocks.entries = [];
        mocks.sent = true;
    });

    it('renders the Newsfeed heading', () => {
        renderWithIntl(<NewsfeedCard />);
        expect(screen.getByText('Newsfeed')).toBeInTheDocument();
    });

    it('renders the View All link to /newsfeed', () => {
        renderWithIntl(<NewsfeedCard />);
        const link = screen.getByText('View All').closest('a');
        expect(link).toHaveAttribute('href', '/newsfeed');
    });

    it('has the data-testid attribute on the card', () => {
        const { container } = renderWithIntl(<NewsfeedCard />);
        expect(container.querySelector('[data-testid="newsfeed-card"]')).toBeInTheDocument();
    });

    it('shows empty state when no entries', () => {
        renderWithIntl(<NewsfeedCard />);
        expect(
            screen.getByText('No recent activity from your follows or cohort.'),
        ).toBeInTheDocument();
    });

    it('orders entries by the date they show, so backdated ones stay down', async () => {
        mocks.sent = false;
        mocks.entries = [
            // Logged last, but dated a week back.
            { id: 'backdated', date: '2026-11-24T20:00:00Z', createdAt: '2026-12-02T09:00:00Z' },
            { id: 'newest', date: '2026-12-01T20:00:00Z', createdAt: '2026-12-01T20:05:00Z' },
            // No date of its own, so its logging time counts.
            { id: 'undated', createdAt: '2026-11-28T12:00:00Z' },
        ];
        renderWithIntl(<NewsfeedCard />);
        const items = await screen.findAllByTestId(/^newsfeed-item-/);
        expect(items.map((item) => item.dataset.testid)).toEqual([
            'newsfeed-item-newest',
            'newsfeed-item-undated',
            'newsfeed-item-backdated',
        ]);
    });
});
