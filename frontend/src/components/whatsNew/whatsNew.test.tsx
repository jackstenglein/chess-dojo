import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    createWhatsNewCardRequestSchema,
    getWhatsNewCardStatus,
    isWhatsNewCardForCohort,
    isWhatsNewCardForTier,
    isWhatsNewCardForViewer,
    sortWhatsNewCards,
    updateWhatsNewCardRequestSchema,
    WhatsNewCard,
    WhatsNewViewer,
} from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '~/messages/en.json';
import { isWhatsNewUnread } from './useWhatsNew';
import { useWhatsNewCardClick } from './useWhatsNewCardClick';
import { WhatsNewCardItem } from './WhatsNewCardItem';

const mocks = vi.hoisted(() => ({
    push: vi.fn(),
    track: vi.fn((_: unknown) => Promise.resolve({ data: {} })),
}));
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/api/whatsNewApi', () => ({ listWhatsNewCards: vi.fn(), trackWhatsNew: mocks.track }));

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
    it('accepts site paths and http(s) links and defaults active', () => {
        const parsed = createWhatsNewCardRequestSchema.parse({
            title: ' Dojo Rush ',
            description: '',
            link: '/puzzles/rush',
        });
        expect(parsed).toMatchObject({ title: 'Dojo Rush', active: true });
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
    it('dates scheduled cards from when they go live', () => {
        const c = card({
            createdAt: '2026-11-01T00:00:00.000Z',
            publishAt: '2026-12-02T00:00:00.000Z',
        });
        expect(isWhatsNewUnread(c, '2026-12-01T00:00:00.000Z', now)).toBe(true);
    });
    it('never counts cards older than 30 days', () => {
        expect(isWhatsNewUnread(card({ createdAt: '2026-10-01T00:00:00.000Z' }), '', now)).toBe(
            false,
        );
    });
});

describe('useWhatsNewCardClick', () => {
    it('opens site links in the app and external links in a new tab', () => {
        const open = vi.spyOn(window, 'open').mockImplementation(() => null);
        const onDone = vi.fn();
        const { result } = renderHook(() => useWhatsNewCardClick(onDone));

        result.current(card({ id: 'starter', link: '/starter-plan' }));
        expect(mocks.push).toHaveBeenCalledWith('/starter-plan');
        expect(onDone).toHaveBeenCalled();
        expect(mocks.track).toHaveBeenCalledWith({ event: 'click', cardIds: ['starter'] });

        // A second click of the same card is not counted again.
        result.current(card({ id: 'starter', link: '/starter-plan' }));
        expect(mocks.track).toHaveBeenCalledTimes(1);

        result.current(card({ link: 'https://example.com' }));
        expect(open).toHaveBeenCalledWith('https://example.com', '_blank', 'noopener,noreferrer');
    });
});

describe('WhatsNewCardItem', () => {
    it('shows the title, description and NEW badge and is clickable', () => {
        const onClick = vi.fn();
        render(
            <NextIntlClientProvider locale='en' messages={{ whatsNew: messages.whatsNew }}>
                <WhatsNewCardItem card={card()} unread onClick={onClick} />
            </NextIntlClientProvider>,
        );
        expect(screen.getByText('Dojo Rush')).toBeInTheDocument();
        expect(screen.getByText('Solve puzzles against the clock')).toBeInTheDocument();
        expect(screen.getByText('NEW')).toBeInTheDocument();
        expect(screen.getByText('Open')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button'));
        expect(onClick).toHaveBeenCalled();
    });

    it('marks only an unread card read, without opening it', () => {
        const onClick = vi.fn();
        const onMarkRead = vi.fn();
        const item = (unread: boolean) => (
            <NextIntlClientProvider locale='en' messages={{ whatsNew: messages.whatsNew }}>
                <WhatsNewCardItem
                    card={card()}
                    unread={unread}
                    onClick={onClick}
                    onMarkRead={onMarkRead}
                />
            </NextIntlClientProvider>
        );
        const { rerender } = render(item(true));
        fireEvent.click(screen.getByRole('button', { name: 'Mark as read: Dojo Rush' }));
        expect(onMarkRead).toHaveBeenCalledTimes(1);
        expect(onClick).not.toHaveBeenCalled();

        rerender(item(false));
        expect(screen.queryByTestId('whats-new-mark-card-read')).toBeNull();
    });
});

describe('isWhatsNewCardForTier', () => {
    const { Free, Basic, Lecture, GameReview } = SubscriptionTier;

    it('shows cards without an audience to everyone', () => {
        for (const tier of [Free, Basic, Lecture, GameReview]) {
            expect(isWhatsNewCardForTier({}, tier)).toBe(true);
            expect(isWhatsNewCardForTier({ audience: 'all' }, tier)).toBe(true);
        }
    });

    it('shows free cards only to free members', () => {
        expect(isWhatsNewCardForTier({ audience: 'free' }, Free)).toBe(true);
        expect(isWhatsNewCardForTier({ audience: 'free' }, Basic)).toBe(false);
    });

    it('shows paid cards to every paid tier, or only the chosen ones', () => {
        expect(isWhatsNewCardForTier({ audience: 'paid' }, Free)).toBe(false);
        expect(isWhatsNewCardForTier({ audience: 'paid', paidTiers: [] }, Lecture)).toBe(true);
        const workshopOnly: Pick<WhatsNewCard, 'audience' | 'paidTiers'> = {
            audience: 'paid',
            paidTiers: [Lecture],
        };
        expect(isWhatsNewCardForTier(workshopOnly, Lecture)).toBe(true);
        expect(isWhatsNewCardForTier(workshopOnly, Basic)).toBe(false);
        expect(isWhatsNewCardForTier(workshopOnly, GameReview)).toBe(false);
    });

    it('defaults new cards to all members and rejects Free as a paid tier', () => {
        const base = { title: 'T', description: '', link: '/x' };
        expect(createWhatsNewCardRequestSchema.parse(base).audience).toBe('all');
        expect(
            createWhatsNewCardRequestSchema.safeParse({
                ...base,
                audience: 'paid',
                paidTiers: [Free],
            }).success,
        ).toBe(false);
    });
});

describe('getWhatsNewCardStatus', () => {
    const now = '2026-12-05T12:00:00.000Z';
    it('is hidden, scheduled, live or expired', () => {
        expect(getWhatsNewCardStatus(card({ active: false }), now)).toBe('hidden');
        expect(getWhatsNewCardStatus(card({ publishAt: '2026-12-06T00:00:00.000Z' }), now)).toBe(
            'scheduled',
        );
        expect(getWhatsNewCardStatus(card({ publishAt: '2026-12-05T00:00:00.000Z' }), now)).toBe(
            'live',
        );
        expect(getWhatsNewCardStatus(card({ expiresAt: '2026-12-05T12:00:00.000Z' }), now)).toBe(
            'expired',
        );
        expect(getWhatsNewCardStatus(card(), now)).toBe('live');
    });
});

describe('isWhatsNewCardForViewer', () => {
    const now = '2026-12-05T12:00:00.000Z';
    const viewer: WhatsNewViewer = {
        tier: SubscriptionTier.Basic,
        cohort: '1200-1300',
        createdAt: '2026-11-20T00:00:00.000Z',
        clickedIds: new Set(),
    };

    it('limits cards to a cohort range', () => {
        expect(isWhatsNewCardForCohort({ minCohort: '1000-1100' }, '1200-1300')).toBe(true);
        expect(isWhatsNewCardForCohort({ maxCohort: '1100-1200' }, '1200-1300')).toBe(false);
        expect(
            isWhatsNewCardForCohort(
                { minCohort: '1200-1300', maxCohort: '1200-1300' },
                '1200-1300',
            ),
        ).toBe(true);
        expect(isWhatsNewCardForCohort({ minCohort: '0-300' }, 'NO_COHORT')).toBe(false);
        expect(isWhatsNewCardForCohort({}, undefined)).toBe(true);
    });

    it('limits cards to new members', () => {
        expect(isWhatsNewCardForViewer(card({ newMemberDays: 30 }), viewer, now)).toBe(true);
        expect(isWhatsNewCardForViewer(card({ newMemberDays: 7 }), viewer, now)).toBe(false);
        expect(
            isWhatsNewCardForViewer(
                card({ newMemberDays: 30 }),
                { ...viewer, createdAt: undefined },
                now,
            ),
        ).toBe(false);
    });

    it('hides a card after a click only when asked to', () => {
        const clicked = { ...viewer, clickedIds: new Set(['id']) };
        expect(isWhatsNewCardForViewer(card(), clicked, now)).toBe(true);
        expect(isWhatsNewCardForViewer(card({ hideAfterClick: true }), clicked, now)).toBe(false);
        expect(isWhatsNewCardForViewer(card({ hideAfterClick: true }), viewer, now)).toBe(true);
    });

    it('hides cards that are not live or not for the tier', () => {
        expect(
            isWhatsNewCardForViewer(card({ publishAt: '2026-12-06T00:00:00.000Z' }), viewer, now),
        ).toBe(false);
        expect(isWhatsNewCardForViewer(card({ audience: 'free' }), viewer, now)).toBe(false);
    });
});

describe('sortWhatsNewCards', () => {
    it('puts pinned cards first, then the newest by when they go live', () => {
        const cards = [
            card({ id: 'old', createdAt: '2026-11-01T00:00:00.000Z' }),
            card({ id: 'pinned', pinned: true, createdAt: '2026-10-01T00:00:00.000Z' }),
            card({
                id: 'scheduled',
                createdAt: '2026-10-15T00:00:00.000Z',
                publishAt: '2026-12-01T00:00:00.000Z',
            }),
        ];
        expect(sortWhatsNewCards(cards).map((c) => c.id)).toEqual(['pinned', 'scheduled', 'old']);
    });
});

describe('schedule and targeting requests', () => {
    const base = { title: 'T', description: '', link: '/x' };
    it('rejects an expiry before going live and a reversed cohort range', () => {
        expect(
            createWhatsNewCardRequestSchema.safeParse({
                ...base,
                publishAt: '2026-12-10T00:00:00.000Z',
                expiresAt: '2026-12-09T00:00:00.000Z',
            }).success,
        ).toBe(false);
        expect(
            createWhatsNewCardRequestSchema.safeParse({
                ...base,
                minCohort: '1500-1600',
                maxCohort: '1000-1100',
            }).success,
        ).toBe(false);
        expect(
            createWhatsNewCardRequestSchema.safeParse({ ...base, minCohort: '1234' }).success,
        ).toBe(false);
    });

    it('lets updates clear the schedule and targeting with null', () => {
        const parsed = updateWhatsNewCardRequestSchema.parse({
            id: 'a',
            publishAt: null,
            minCohort: null,
            newMemberDays: null,
        });
        expect(parsed).toMatchObject({ publishAt: null, minCohort: null, newMemberDays: null });
    });
});
