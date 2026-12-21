import {
    SubscriptionStatus,
    SubscriptionTier,
    User,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JanuaryNoteCard } from './JanuaryNoteCard';

const mocks = vi.hoisted(() => ({
    now: undefined as Date | undefined,
    track: vi.fn(),
}));

vi.mock('./useJanuaryNow', () => ({ useJanuaryNow: () => mocks.now }));
vi.mock('./track', () => ({ trackJanuary: mocks.track }));
vi.mock('@/components/navigation/Link', () => ({
    Link: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
        <a href={href} {...rest}>
            {children}
        </a>
    ),
}));

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

function member(createdAt: string, tutorials: Record<string, boolean> = {}): User {
    return {
        subscriptionStatus: SubscriptionStatus.Subscribed,
        subscriptionTier: SubscriptionTier.Basic,
        createdAt,
        tutorials,
    } as User;
}

const inWindow = '2026-12-28T00:00:00.000Z';
const fromBefore = '2026-06-01T00:00:00.000Z';

describe('JanuaryNoteCard', () => {
    it('shows nothing before the promotion starts', () => {
        mocks.now = new Date('2026-12-18T12:00:00.000Z');
        const { container } = render(<JanuaryNoteCard user={member(inWindow)} />);
        expect(container).toBeEmptyDOMElement();
        expect(mocks.track).not.toHaveBeenCalled();
    });

    it('shows nothing until the time is known', () => {
        mocks.now = undefined;
        const { container } = render(<JanuaryNoteCard user={member(inWindow)} />);
        expect(container).toBeEmptyDOMElement();
    });

    it('gives a cohort member the Starter Plan deadline and a link to the offer', () => {
        mocks.now = new Date('2027-01-15T12:00:00.000Z');
        render(<JanuaryNoteCard user={member(inWindow)} />);

        expect(screen.getByTestId('january-note-cohortProgress')).toHaveTextContent('January 31');
        const link = screen.getByRole('link', { name: 'How it works' });
        expect(link).toHaveAttribute('href', '/live-classes');
        expect(mocks.track).toHaveBeenCalledWith('view', {
            placement: 'training_plan',
            audience: 'cohort',
        });

        fireEvent.click(link);
        expect(mocks.track).toHaveBeenCalledWith('cta', {
            placement: 'training_plan',
            audience: 'cohort',
            action: 'see_offer',
        });
    });

    it('tells a cohort member in February that the month is free, with no upgrade pitch', () => {
        mocks.now = new Date('2027-02-05T12:00:00.000Z');
        render(<JanuaryNoteCard user={member(inWindow, { StarterPlan: true })} />);
        const note = screen.getByTestId('january-note-cohortDone');
        expect(note).toHaveTextContent('premium Dojo plan free for February');
        expect(note).not.toHaveTextContent('50%');
    });

    it('covers both routes for a member whose account is older than the window', () => {
        mocks.now = new Date('2027-01-15T12:00:00.000Z');
        render(<JanuaryNoteCard user={member(fromBefore)} />);
        const note = screen.getByTestId('january-note-memberUpgrade');
        expect(note).toHaveTextContent('15 hours of Dojo Work');
        expect(note).toHaveTextContent('finish the Starter Plan by January 31');
    });
});
