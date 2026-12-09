import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '~/messages/en.json';
import { AdminWhatsNewPage } from './AdminWhatsNewPage';

const api = vi.hoisted(() => ({
    listWhatsNewCards: vi.fn(() => Promise.resolve({ data: { cards: [] } })),
    createWhatsNewCard: vi.fn((req: Record<string, unknown>) =>
        Promise.resolve({
            data: { ...req, type: 'WHATS_NEW', id: 'new', createdAt: 'x', updatedAt: 'x' },
        }),
    ),
    updateWhatsNewCard: vi.fn(),
    deleteWhatsNewCard: vi.fn(),
}));
vi.mock('@/api/whatsNewApi', () => api);
vi.mock('@/components/navigation/Link', () => ({
    Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
        <a href={href}>{children}</a>
    ),
}));
vi.mock('@/components/whatsNew/useWhatsNew', () => ({ invalidateWhatsNew: vi.fn() }));
vi.mock('@/loading/LoadingPage', () => ({ default: () => <div>loading</div> }));

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

function renderPage() {
    return render(
        <NextIntlClientProvider locale='en' messages={{ whatsNew: messages.whatsNew }}>
            <AdminWhatsNewPage />
        </NextIntlClientProvider>,
    );
}

describe('AdminWhatsNewPage', () => {
    it('creates a Starter Plan card that links to the switch page', async () => {
        renderPage();
        await screen.findByText('No cards yet.');
        expect(screen.getByRole('button', { name: 'Create card' })).toBeDisabled();
        expect(screen.queryByLabelText(/When clicked/)).toBeNull();

        fireEvent.click(screen.getByText('Starter Plan'));
        expect(screen.getByLabelText(/^Link/)).toHaveValue('/starter-plan');

        fireEvent.click(screen.getByRole('button', { name: 'Create card' }));
        await waitFor(() =>
            expect(api.createWhatsNewCard).toHaveBeenCalledWith(
                expect.objectContaining({
                    title: 'Try the Dojo Starter Plan',
                    link: '/starter-plan',
                    active: true,
                    icon: 'rocket',
                    newMemberDays: 30,
                    hideAfterClick: true,
                }),
            ),
        );
        expect(api.createWhatsNewCard.mock.calls[0][0]).not.toHaveProperty('action');
        expect(await screen.findAllByText('Try the Dojo Starter Plan')).not.toHaveLength(0);
    });

    it('blocks saving an invalid link', async () => {
        renderPage();
        await screen.findByText('No cards yet.');
        fireEvent.click(screen.getByText('Dojo Rush'));
        expect(screen.getByRole('button', { name: 'Create card' })).toBeEnabled();

        fireEvent.change(screen.getByLabelText(/^Link/), { target: { value: 'puzzles/rush' } });
        expect(screen.getByText(/Use a site path starting with \//)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Create card' })).toBeDisabled();
    });

    it('lets admins pick an icon for the card', async () => {
        renderPage();
        await screen.findByText('No cards yet.');
        expect(screen.getByRole('button', { name: 'General' })).toHaveAttribute(
            'aria-pressed',
            'true',
        );

        fireEvent.click(screen.getByText('Dojo Rush'));
        expect(screen.getByRole('button', { name: 'Puzzles / tactics' })).toHaveAttribute(
            'aria-pressed',
            'true',
        );

        fireEvent.click(screen.getByRole('button', { name: 'Tournaments' }));
        fireEvent.click(screen.getByRole('button', { name: 'Create card' }));
        await waitFor(() =>
            expect(api.createWhatsNewCard).toHaveBeenCalledWith(
                expect.objectContaining({ icon: 'trophy', link: '/puzzles/rush' }),
            ),
        );
        expect(api.createWhatsNewCard.mock.calls[0][0]).not.toHaveProperty('imageUrl');
    });

    it('limits a card to chosen paid tiers', async () => {
        renderPage();
        await screen.findByText('No cards yet.');
        fireEvent.click(screen.getByText('Dojo Rush'));

        fireEvent.mouseDown(screen.getByRole('combobox', { name: /Who sees it/ }));
        fireEvent.click(await screen.findByRole('option', { name: 'Paid members' }));
        fireEvent.click(screen.getByLabelText('Core'));
        fireEvent.click(screen.getByLabelText('Workshop'));
        fireEvent.click(screen.getByLabelText('Sensei Review'));
        expect(screen.getByText('Pick at least one paid tier')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Create card' })).toBeDisabled();

        fireEvent.click(screen.getByLabelText('Sensei Review'));
        fireEvent.click(screen.getByRole('button', { name: 'Create card' }));
        await waitFor(() =>
            expect(api.createWhatsNewCard).toHaveBeenCalledWith(
                expect.objectContaining({
                    active: true,
                    audience: 'paid',
                    paidTiers: ['GAME_REVIEW'],
                }),
            ),
        );
        expect(await screen.findByTestId('whats-new-audience')).toHaveTextContent(
            'Paid: Sensei Review',
        );
    });

    it('saves a hidden card as inactive', async () => {
        renderPage();
        await screen.findByText('No cards yet.');
        fireEvent.click(screen.getByText('Dojo Rush'));
        fireEvent.mouseDown(screen.getByRole('combobox', { name: /Who sees it/ }));
        fireEvent.click(await screen.findByRole('option', { name: 'Hidden (admins only)' }));
        fireEvent.click(screen.getByRole('button', { name: 'Create card' }));
        await waitFor(() =>
            expect(api.createWhatsNewCard).toHaveBeenCalledWith(
                expect.objectContaining({ active: false, audience: 'all', paidTiers: [] }),
            ),
        );
    });

    it('schedules a pinned card for a cohort range', async () => {
        renderPage();
        await screen.findByText('No cards yet.');
        fireEvent.click(screen.getByText('Dojo Rush'));

        const publish = screen.getByLabelText('Goes live');
        const expires = screen.getByLabelText('Hide after');
        fireEvent.change(publish, { target: { value: '2027-01-10T09:00' } });
        fireEvent.change(expires, { target: { value: '2027-01-09T09:00' } });
        expect(screen.getByText('Must be after it goes live')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Create card' })).toBeDisabled();
        fireEvent.change(expires, { target: { value: '2027-01-20T09:00' } });

        fireEvent.click(screen.getByLabelText('Pin to top'));
        fireEvent.mouseDown(screen.getByRole('combobox', { name: /Lowest cohort/ }));
        fireEvent.click(await screen.findByRole('option', { name: '1000-1100' }));

        fireEvent.click(screen.getByRole('button', { name: 'Create card' }));
        await waitFor(() =>
            expect(api.createWhatsNewCard).toHaveBeenCalledWith(
                expect.objectContaining({
                    pinned: true,
                    publishAt: new Date('2027-01-10T09:00').toISOString(),
                    expiresAt: new Date('2027-01-20T09:00').toISOString(),
                    minCohort: '1000-1100',
                    maxCohort: undefined,
                }),
            ),
        );
        expect(await screen.findByTestId('whats-new-status')).toHaveTextContent(/^Goes live/);
        expect(screen.getByTestId('whats-new-pinned')).toBeInTheDocument();
        expect(screen.getByTestId('whats-new-targeting')).toHaveTextContent(
            'Cohorts 1000-1100 and up',
        );
    });

    it('clears the schedule with null when editing', async () => {
        api.listWhatsNewCards.mockResolvedValueOnce({
            data: {
                cards: [
                    {
                        type: 'WHATS_NEW',
                        id: 'c1',
                        title: 'Old',
                        description: '',
                        link: '/a',
                        active: true,
                        expiresAt: '2027-01-01T00:00:00.000Z',
                        createdAt: '2026-12-01T00:00:00.000Z',
                        updatedAt: '2026-12-01T00:00:00.000Z',
                    },
                ],
                stats: { c1: { views: 1240, clicks: 312 } },
            } as never,
        });
        api.updateWhatsNewCard.mockImplementation((req: Record<string, unknown>) =>
            Promise.resolve({
                data: { ...req, type: 'WHATS_NEW', createdAt: 'x', updatedAt: 'x' },
            }),
        );
        renderPage();
        expect(await screen.findByTestId('whats-new-stats')).toHaveTextContent(
            'Seen by 1,240 · 312 clicked (25%)',
        );

        fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
        fireEvent.change(screen.getByLabelText('Hide after'), { target: { value: '' } });
        fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
        await waitFor(() =>
            expect(api.updateWhatsNewCard).toHaveBeenCalledWith(
                expect.objectContaining({ id: 'c1', expiresAt: null, publishAt: null }),
            ),
        );
    });
});
