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
});
