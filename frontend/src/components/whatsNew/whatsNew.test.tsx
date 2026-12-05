import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    createWhatsNewCardRequestSchema,
    isWhatsNewCardForTier,
    WhatsNewCard,
} from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '~/messages/en.json';
import { isWhatsNewUnread } from './useWhatsNew';
import { useWhatsNewCardClick } from './useWhatsNewCardClick';
import { WhatsNewCardItem } from './WhatsNewCardItem';

const mocks = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ push: mocks.push }) }));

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

        result.current(card({ link: '/starter-plan' }));
        expect(mocks.push).toHaveBeenCalledWith('/starter-plan');
        expect(onDone).toHaveBeenCalled();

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
