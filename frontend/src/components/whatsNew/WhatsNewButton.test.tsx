import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '~/messages/en.json';
import { WhatsNewButton } from './WhatsNewButton';

const mocks = vi.hoisted(() => ({
    isAdmin: false,
    cards: [] as unknown[],
    unreadCount: 0,
    markSeen: vi.fn(),
    markAllSeen: vi.fn(),
    track: vi.fn((_: unknown) => Promise.resolve({ data: {} })),
}));

vi.mock('@/api/whatsNewApi', () => ({ listWhatsNewCards: vi.fn(), trackWhatsNew: mocks.track }));
vi.mock('@/auth/Auth', () => ({ useAuth: () => ({ user: { isAdmin: mocks.isAdmin } }) }));
vi.mock('@/components/navigation/Link', () => ({
    Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
        <a href={href}>{children}</a>
    ),
}));
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('./useWhatsNew', async (importOriginal) => ({
    ...(await importOriginal<typeof import('./useWhatsNew')>()),
    useWhatsNew: () => ({
        cards: mocks.cards,
        loading: false,
        error: false,
        isUnread: () => true,
        markSeen: mocks.markSeen,
        unreadCount: mocks.unreadCount,
        markAllSeen: mocks.markAllSeen,
        retry: vi.fn(),
    }),
}));

afterEach(() => {
    cleanup();
    mocks.isAdmin = false;
    mocks.cards = [];
    mocks.unreadCount = 0;
    mocks.markSeen.mockClear();
    mocks.markAllSeen.mockClear();
    mocks.track.mockClear();
});

function renderOpen() {
    render(
        <NextIntlClientProvider locale='en' messages={{ whatsNew: messages.whatsNew }}>
            <WhatsNewButton />
        </NextIntlClientProvider>,
    );
    fireEvent.click(screen.getByTestId('whats-new'));
}

describe('WhatsNewButton', () => {
    it('tells members to go train when there is nothing new', () => {
        mocks.isAdmin = false;
        renderOpen();
        expect(screen.getByText('No updates for now, go train!')).toBeInTheDocument();
        expect(screen.queryByTestId('whats-new-manage')).toBeNull();
    });

    it('keeps new cards unread until the member marks them read', () => {
        mocks.cards = [
            {
                type: 'WHATS_NEW',
                id: '1',
                title: 'New: Dojo Rush trainer',
                description: 'Race the clock',
                link: '/puzzles/rush',
                active: true,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
            },
        ];
        mocks.unreadCount = 1;
        renderOpen();

        expect(screen.getByText('New: Dojo Rush trainer')).toBeInTheDocument();
        expect(screen.getByText('NEW')).toBeInTheDocument();
        expect(mocks.markSeen).not.toHaveBeenCalled();
        expect(mocks.markAllSeen).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId('whats-new-mark-card-read'));
        expect(mocks.markSeen).toHaveBeenCalledWith('1');
        expect(mocks.markAllSeen).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId('whats-new-mark-read'));
        expect(mocks.markAllSeen).toHaveBeenCalledTimes(1);
    });

    it('records the shown cards as viewed', () => {
        mocks.cards = [
            {
                type: 'WHATS_NEW',
                id: 'viewed-card',
                title: 'Seen',
                description: '',
                link: '/a',
                active: true,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
            },
        ];
        renderOpen();
        expect(mocks.track).toHaveBeenCalledWith({ event: 'view', cardIds: ['viewed-card'] });
    });

    it('hides Mark as read when nothing is unread', () => {
        renderOpen();
        expect(screen.queryByTestId('whats-new-mark-read')).toBeNull();
    });

    it('gives admins a link to manage the cards', () => {
        mocks.isAdmin = true;
        renderOpen();
        expect(screen.getByText('Manage cards').closest('a')).toHaveAttribute(
            'href',
            '/admin/whats-new',
        );
    });
});
