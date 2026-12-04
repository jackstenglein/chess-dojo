import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '~/messages/en.json';
import { WhatsNewButton } from './WhatsNewButton';

const mocks = vi.hoisted(() => ({ isAdmin: false }));

vi.mock('@/auth/Auth', () => ({ useAuth: () => ({ user: { isAdmin: mocks.isAdmin } }) }));
vi.mock('@/components/navigation/Link', () => ({
    Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
        <a href={href}>{children}</a>
    ),
}));
vi.mock('./useWhatsNew', () => ({
    useWhatsNew: () => ({
        cards: [],
        loading: false,
        error: false,
        lastSeen: '',
        unreadCount: 0,
        markAllSeen: vi.fn(),
        retry: vi.fn(),
    }),
}));

afterEach(cleanup);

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

    it('gives admins a link to manage the cards', () => {
        mocks.isAdmin = true;
        renderOpen();
        expect(screen.getByText('Manage cards').closest('a')).toHaveAttribute(
            'href',
            '/admin/whats-new',
        );
    });
});
