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
    uploadWhatsNewImage: vi.fn(() =>
        Promise.resolve('https://pictures.example.com/whats-new/abc.webp'),
    ),
}));
vi.mock('@/api/whatsNewApi', () => api);
vi.mock('@/components/whatsNew/resizeImage', () => ({
    resizeImageForUpload: vi.fn(() => Promise.resolve({ contentType: 'image/webp', data: 'AAAA' })),
}));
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
    it('creates a Starter Plan card from its template', async () => {
        renderPage();
        await screen.findByText('No cards yet.');
        expect(screen.getByRole('button', { name: 'Create card' })).toBeDisabled();

        fireEvent.click(screen.getByText('Starter Plan'));
        // The preview shows the Starter Plan call to action, and there is no link field.
        expect(screen.getAllByText('Start the Starter Plan').length).toBeGreaterThan(0);
        expect(screen.queryByLabelText(/^Link/)).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Create card' }));
        await waitFor(() =>
            expect(api.createWhatsNewCard).toHaveBeenCalledWith(
                expect.objectContaining({
                    action: 'START_STARTER_PLAN',
                    title: 'Try the Dojo Starter Plan',
                    link: '/profile?view=progress',
                    active: true,
                    imageUrl: undefined,
                }),
            ),
        );
        expect(api.createWhatsNewCard.mock.calls[0][0].description).toContain('stays completed');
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

    it('uploads an image and uses it as the thumbnail', async () => {
        renderPage();
        await screen.findByText('No cards yet.');
        const file = new File(['x'], 'rush.png', { type: 'image/png' });
        fireEvent.change(screen.getByTestId('whats-new-image-input'), {
            target: { files: [file] },
        });

        await waitFor(() =>
            expect(screen.getByLabelText(/^Image URL/)).toHaveValue(
                'https://pictures.example.com/whats-new/abc.webp',
            ),
        );
        expect(api.uploadWhatsNewImage).toHaveBeenCalledWith({
            contentType: 'image/webp',
            data: 'AAAA',
        });
        fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
        expect(screen.getByLabelText(/^Image URL/)).toHaveValue('');
    });
});
