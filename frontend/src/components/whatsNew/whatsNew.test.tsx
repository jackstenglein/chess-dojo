import {
    createWhatsNewCardRequestSchema,
    STARTER_PLAN_LINK,
    WhatsNewCard,
} from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '~/messages/en.json';
import { isWhatsNewUnread } from './useWhatsNew';
import { useWhatsNewCardClick } from './useWhatsNewCardClick';
import { WhatsNewCardItem } from './WhatsNewCardItem';

const mocks = vi.hoisted(() => ({
    user: {},
    apiUpdateUser: vi.fn((update: Record<string, unknown>) => Promise.resolve({ data: update })),
    authUpdateUser: vi.fn(),
    push: vi.fn(),
}));

vi.mock('@/auth/Auth', () => ({
    useAuth: () => ({ user: mocks.user, updateUser: mocks.authUpdateUser }),
}));
vi.mock('@/api/Api', () => ({ useApi: () => ({ updateUser: mocks.apiUpdateUser }) }));
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/api/Request', () => ({
    useRequest: () => ({
        onStart: vi.fn(),
        onSuccess: vi.fn(),
        onFailure: vi.fn(),
        isLoading: () => false,
    }),
}));

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

function card(overrides: Partial<WhatsNewCard> = {}): WhatsNewCard {
    return {
        type: 'WHATS_NEW',
        id: 'id',
        title: 'Dojo Rush',
        description: 'Solve puzzles against the clock',
        link: '/puzzles/rush',
        active: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        ...overrides,
    };
}

describe('createWhatsNewCardRequestSchema', () => {
    it('accepts site paths and http(s) links and defaults action and active', () => {
        const parsed = createWhatsNewCardRequestSchema.parse({
            title: ' Dojo Rush ',
            description: '',
            link: '/puzzles/rush',
        });
        expect(parsed).toMatchObject({ title: 'Dojo Rush', action: 'LINK', active: true });
        expect(
            createWhatsNewCardRequestSchema.safeParse({
                title: 'x',
                description: '',
                link: 'https://chessdojo.club',
            }).success,
        ).toBe(true);
    });

    it('rejects other links and overlong titles', () => {
        for (const bad of [
            { title: 'x', description: '', link: 'javascript:alert(1)' },
            { title: 'x'.repeat(81), description: '', link: '/a' },
            { title: '', description: '', link: '/a' },
        ]) {
            expect(createWhatsNewCardRequestSchema.safeParse(bad).success).toBe(false);
        }
    });
});

describe('isWhatsNewUnread', () => {
    const now = Date.parse('2026-12-04T00:00:00Z');
    it('counts recent cards newer than the last seen one', () => {
        const c = card({ createdAt: '2026-12-01T00:00:00.000Z' });
        expect(isWhatsNewUnread(c, '', now)).toBe(true);
        expect(isWhatsNewUnread(c, '2026-12-01T00:00:00.000Z', now)).toBe(false);
    });
    it('never counts cards older than 30 days', () => {
        expect(isWhatsNewUnread(card({ createdAt: '2026-10-01T00:00:00.000Z' }), '', now)).toBe(
            false,
        );
    });
});

describe('useWhatsNewCardClick', () => {
    it('starts the Starter Plan keeping all existing progress', async () => {
        mocks.user = {
            createdAt: '2020-01-01T00:00:00Z',
            progress: { task: { count: 5 } },
            tutorials: {
                SomeTutorial: true,
                StarterPlan: true,
                'starter:abc:10:1700000000000': true,
            },
        };
        const onDone = vi.fn();
        const { result } = renderHook(() => useWhatsNewCardClick(onDone));
        await act(() => result.current.onClick(card({ action: 'START_STARTER_PLAN' })));

        const expected = {
            tutorials: {
                SomeTutorial: true,
                'starter:abc:10:1700000000000': true,
                StarterPlanStarted: true,
            },
        };
        expect(mocks.apiUpdateUser).toHaveBeenCalledWith(expected);
        expect(mocks.authUpdateUser).toHaveBeenCalledWith(expected);
        // Only tutorials are sent: real task progress is never touched.
        expect(Object.keys(mocks.apiUpdateUser.mock.calls[0][0])).toEqual(['tutorials']);
        expect(mocks.push).toHaveBeenCalledWith(STARTER_PLAN_LINK);
        expect(onDone).toHaveBeenCalled();
    });

    it('does not update the user when they are already on the Starter Plan', async () => {
        mocks.user = { createdAt: '2020-01-01T00:00:00Z', tutorials: { StarterPlanStarted: true } };
        const { result } = renderHook(() => useWhatsNewCardClick());
        await act(() => result.current.onClick(card({ action: 'START_STARTER_PLAN' })));
        expect(mocks.apiUpdateUser).not.toHaveBeenCalled();
        expect(mocks.push).toHaveBeenCalledWith(STARTER_PLAN_LINK);
    });

    it('opens site links in the app and external links in a new tab', async () => {
        const open = vi.spyOn(window, 'open').mockImplementation(() => null);
        const { result } = renderHook(() => useWhatsNewCardClick());
        await act(() => result.current.onClick(card()));
        expect(mocks.push).toHaveBeenCalledWith('/puzzles/rush');
        await act(() => result.current.onClick(card({ link: 'https://example.com' })));
        expect(open).toHaveBeenCalledWith('https://example.com', '_blank', 'noopener,noreferrer');
        expect(mocks.apiUpdateUser).not.toHaveBeenCalled();
    });
});

describe('WhatsNewCardItem', () => {
    function renderCard(props: Parameters<typeof WhatsNewCardItem>[0]) {
        return render(
            <NextIntlClientProvider locale='en' messages={{ whatsNew: messages.whatsNew }}>
                <WhatsNewCardItem {...props} />
            </NextIntlClientProvider>,
        );
    }

    it('shows the title, description and NEW badge and is clickable', () => {
        const onClick = vi.fn();
        renderCard({ card: card(), unread: true, onClick });
        expect(screen.getByText('Dojo Rush')).toBeInTheDocument();
        expect(screen.getByText('Solve puzzles against the clock')).toBeInTheDocument();
        expect(screen.getByText('NEW')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button'));
        expect(onClick).toHaveBeenCalled();
    });

    it('labels Starter Plan cards by whether the member is on it', () => {
        renderCard({ card: card({ action: 'START_STARTER_PLAN' }), onStarterPlan: false });
        expect(screen.getByText('Start the Starter Plan')).toBeInTheDocument();
        cleanup();
        renderCard({ card: card({ action: 'START_STARTER_PLAN' }), onStarterPlan: true });
        expect(screen.getByText('Continue the Starter Plan')).toBeInTheDocument();
    });
});
