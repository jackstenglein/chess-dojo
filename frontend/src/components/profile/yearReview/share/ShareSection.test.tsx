import { EventType, trackEvent } from '@/analytics/events';
import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { forwardRef, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { strongYear, thinYear } from './cardModel.fixtures';
import { ShareSection } from './ShareSection';

const auth = vi.hoisted(() => ({
    user: undefined as { username?: string } | undefined,
    status: 'Unauthenticated',
}));

const renderCard = vi.hoisted(() =>
    vi.fn(() => Promise.resolve(new Blob(['png'], { type: 'image/png' }))),
);
const saveCard = vi.hoisted(() =>
    vi.fn((_blob: Blob, _fileName: string, _title: string) => Promise.resolve()),
);

vi.mock('@/auth/Auth', () => ({
    AuthStatus: {
        Loading: 'Loading',
        Authenticated: 'Authenticated',
        Unauthenticated: 'Unauthenticated',
    },
    useAuth: () => auth,
}));

vi.mock('@/config', () => ({
    getConfig: () => ({ baseUrl: 'https://www.chessdojo.club/' }),
}));

vi.mock('@/components/navigation/Link', () => ({
    Link: forwardRef<HTMLAnchorElement, { href?: string; children?: ReactNode }>(function TestLink(
        { href, children, ...props },
        ref,
    ) {
        return (
            <a ref={ref} href={href} {...props}>
                {children}
            </a>
        );
    }),
}));

vi.mock('@/analytics/events', () => ({
    EventType: { PostmortemShare: 'postmortem_share' },
    trackEvent: vi.fn(),
}));

vi.mock('@/components/landing/fonts', () => ({
    anton: { style: { fontFamily: 'Anton' } },
    barlow: { style: { fontFamily: 'Barlow' } },
    barlowCondensed: { style: { fontFamily: 'Barlow Condensed' } },
}));

vi.mock('./renderCard', () => ({
    renderPostmortemCard: renderCard,
}));

vi.mock('./saveCard', () => ({
    savePostmortemCard: saveCard,
}));

const writeText = vi.fn(() => Promise.resolve());

function renderSection(review: typeof strongYear = strongYear, username = 'ada') {
    return renderWithIntl(<ShareSection username={username} year='2025' review={review} />);
}

describe('ShareSection', () => {
    beforeEach(() => {
        auth.user = undefined;
        auth.status = 'Unauthenticated';
        writeText.mockClear();
        renderCard.mockClear();
        saveCard.mockClear();
        vi.mocked(trackEvent).mockClear();
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText },
        });
        Reflect.deleteProperty(navigator, 'share');
    });

    afterEach(() => {
        cleanup();
    });

    it('shows a signup link to a signed-out visitor and no owner actions', () => {
        renderSection();
        expect(screen.getByTestId('postmortem-card')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Create your account' })).toHaveAttribute(
            'href',
            '/signup',
        );
        expect(screen.queryByRole('button', { name: 'Save image' })).not.toBeInTheDocument();
        expect(screen.getByText("Ada Lovelace's 2025 in the Dojo")).toBeInTheDocument();
    });

    it('shows nothing when the year is too thin for a card', () => {
        renderSection(thinYear);
        expect(screen.queryByTestId('postmortem-share')).not.toBeInTheDocument();
    });

    it('links a signed-in member to their own postmortem', () => {
        auth.user = { username: 'grace' };
        auth.status = 'Authenticated';
        renderSection();
        expect(screen.getByRole('link', { name: 'See your own postmortem' })).toHaveAttribute(
            'href',
            '/postmortem',
        );
        expect(screen.queryByRole('link', { name: 'Create your account' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Save image' })).not.toBeInTheDocument();
    });

    it('waits for auth before showing a call to action', () => {
        auth.status = 'Loading';
        renderSection();
        expect(screen.getByTestId('postmortem-card')).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Create your account' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Save image' })).not.toBeInTheDocument();
    });

    it('lets the owner save, switch format, and copy the link', async () => {
        auth.user = { username: 'ada' };
        auth.status = 'Authenticated';
        renderSection();

        expect(screen.getByText('Your 2025 on one card')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Share' })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Save image' }));
        await waitFor(() => expect(saveCard).toHaveBeenCalledTimes(1));
        expect(saveCard.mock.calls[0]?.[1]).toBe('chessdojo-postmortem-2025-story.png');
        expect(trackEvent).toHaveBeenCalledWith(EventType.PostmortemShare, {
            method: 'image',
            format: 'story',
            year: '2025',
        });

        fireEvent.click(screen.getByRole('button', { name: 'Post 4:5' }));
        fireEvent.click(screen.getByRole('button', { name: 'Save image' }));
        await waitFor(() => expect(saveCard).toHaveBeenCalledTimes(2));
        expect(saveCard.mock.calls[1]?.[1]).toBe('chessdojo-postmortem-2025-post.png');

        fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
        await waitFor(() =>
            expect(writeText).toHaveBeenCalledWith(
                'https://www.chessdojo.club/profile/ada/postmortem/2025?utm_source=share&utm_medium=postmortem_card',
            ),
        );
        expect(trackEvent).toHaveBeenCalledWith(EventType.PostmortemShare, {
            method: 'copy_link',
            format: undefined,
            year: '2025',
        });
        expect(screen.getByText('Link copied')).toBeInTheDocument();
    });

    it('shows Share when the browser has a share sheet', async () => {
        auth.user = { username: 'ada' };
        auth.status = 'Authenticated';
        const share = vi.fn(() => Promise.resolve());
        Object.defineProperty(navigator, 'share', { configurable: true, value: share });
        renderSection();
        const button = await screen.findByRole('button', { name: 'Share' });
        fireEvent.click(button);
        await waitFor(() => expect(share).toHaveBeenCalled());
        expect(trackEvent).toHaveBeenCalledWith(EventType.PostmortemShare, {
            method: 'native',
            format: undefined,
            year: '2025',
        });
    });
});
