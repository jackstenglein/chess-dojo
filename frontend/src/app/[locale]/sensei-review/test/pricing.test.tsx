import { member, mocks, renderPage, scrollIntoView, setViewport } from './harness';

import { EventType } from '@/analytics/events';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PRICING } from '../content/pricing';
import { ANCHORS } from '../content/shared';

const SIGNUP = '/signup?redirectUri=%2Fsensei-review';
const USD = (value: number) => ({ currency: 'USD', value });

function pricing() {
    return within(screen.getByRole('region', { name: 'Pick your plan' }));
}

function card(name: 'Workshops' | 'Sensei Review') {
    return within(pricing().getByRole('article', { name }));
}

const BAR = { name: /^Sensei Review: \$200 a month/ };

/** The sticky bar, or null while it is out of the way. */
function stickyBar() {
    return screen.queryByRole('complementary', BAR);
}

/** Scrolls a section onto the screen, or off it. */
function scroll(id: string, onScreen: boolean) {
    act(() => scrollIntoView(document.getElementById(id), onScreen));
}

/** Scrolls past the hero, which is when the sticky bar comes up. */
const leaveHero = () => scroll(ANCHORS.hero, false);

/** The two places this ticket puts "Join Sensei Review". */
const JOIN_BUTTONS = [
    ['the pricing card', 'pricing', () => card('Sensei Review')],
    [
        'the sticky bar',
        'sticky-bar',
        () => {
            leaveHero();
            return within(screen.getByRole('complementary', BAR));
        },
    ],
] as const;

describe('pricing toggle', () => {
    it('shows the monthly prices first', () => {
        renderPage();

        expect(card('Sensei Review').getByText('$200 a month')).toBeInTheDocument();
        expect(card('Sensei Review').getByText('Billed monthly')).toBeInTheDocument();
        expect(card('Workshops').getByText('$75 a month')).toBeInTheDocument();
        expect(card('Workshops').getByText('Billed monthly')).toBeInTheDocument();
        expect(pricing().getByRole('button', { name: 'Monthly' })).toHaveAttribute(
            'aria-pressed',
            'true',
        );
    });

    it('switches both cards to the yearly prices, with what is billed and saved', () => {
        renderPage();

        fireEvent.click(pricing().getByRole('button', { name: 'Yearly' }));

        expect(card('Sensei Review').getByText('$180 a month')).toBeInTheDocument();
        expect(pricing().getByRole('article', { name: 'Sensei Review' })).toHaveTextContent(
            'Billed $2,160 once a year. You save $240.',
        );
        expect(card('Workshops').getByText('$67 a month')).toBeInTheDocument();
        expect(pricing().getByRole('article', { name: 'Workshops' })).toHaveTextContent(
            'Billed $804 once a year. You save $96.',
        );

        fireEvent.click(pricing().getByRole('button', { name: 'Monthly' }));

        expect(card('Sensei Review').getByText('$200 a month')).toBeInTheDocument();
        expect(card('Workshops').getByText('$75 a month')).toBeInTheDocument();
    });

    it('shows what yearly saves only once yearly is picked', () => {
        renderPage();
        expect(pricing().queryByText(/^You save/)).toBeNull();

        fireEvent.click(pricing().getByRole('button', { name: 'Yearly' }));

        expect(card('Sensei Review').getByText(PRICING.senseiReview.saving)).toBeInTheDocument();
        expect(card('Workshops').getByText(PRICING.workshops.saving)).toBeInTheDocument();
    });

    it('lists everything each plan includes', () => {
        renderPage();

        for (const [name, plan] of [
            ['Workshops', PRICING.workshops],
            ['Sensei Review', PRICING.senseiReview],
        ] as const) {
            const lines = card(name).getAllByRole('listitem');
            expect(lines.map((item) => item.textContent)).toEqual(
                plan.inclusions.map((item) => item.text),
            );
        }
    });

    it('changes the prices at once under reduced motion', () => {
        setViewport({ reducedMotion: true });
        renderPage();

        fireEvent.click(pricing().getByRole('button', { name: 'Yearly' }));

        const text = screen.getByRole('region', { name: 'Pick your plan' }).textContent;
        expect(text).not.toContain('200');
        expect(text).not.toContain('75');
    });

    it('says on the Workshops card that games are not reviewed', () => {
        renderPage();

        expect(card('Workshops').getByText(/Your games are not reviewed\./)).toBeInTheDocument();
    });
});

describe.each(JOIN_BUTTONS)('Join Sensei Review, from %s', (_, location, find) => {
    const join = () => find().getByRole('button', { name: 'Join Sensei Review' });

    it('sends a logged-out buyer to sign up, then resumes the yearly checkout once', async () => {
        const { unmount } = renderPage();
        fireEvent.click(pricing().getByRole('button', { name: 'Yearly' }));

        fireEvent.click(join());

        expect(mocks.push).toHaveBeenCalledWith(SIGNUP);
        expect(mocks.onSubscribe).not.toHaveBeenCalled();

        // They come back signed up.
        unmount();
        mocks.auth = { status: 'Authenticated', user: member(SubscriptionTier.Free) };
        const back = renderPage();
        await waitFor(() => expect(mocks.onSubscribe).toHaveBeenCalledTimes(1));
        expect(mocks.onSubscribe).toHaveBeenCalledWith(
            SubscriptionTier.GameReview,
            'year',
            USD(180),
        );

        back.unmount();
        renderPage();
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(mocks.onSubscribe).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['a free member', member(SubscriptionTier.Free)],
        ['a Core member', member(SubscriptionTier.Basic, true)],
        ['a Workshops member, as an upgrade', member(SubscriptionTier.Lecture, true)],
    ])('starts checkout at the picked interval for %s', (_who, user) => {
        mocks.auth = { status: 'Authenticated', user };
        renderPage();

        fireEvent.click(join());
        expect(mocks.onSubscribe).toHaveBeenLastCalledWith(
            SubscriptionTier.GameReview,
            'month',
            USD(200),
        );

        fireEvent.click(pricing().getByRole('button', { name: 'Yearly' }));
        fireEvent.click(join());
        expect(mocks.onSubscribe).toHaveBeenLastCalledWith(
            SubscriptionTier.GameReview,
            'year',
            USD(180),
        );
        expect(mocks.push).not.toHaveBeenCalled();
    });

    it('waits while the login state loads', () => {
        mocks.auth = { status: 'Loading', user: undefined };
        renderPage();

        expect(join()).toBeDisabled();
    });

    it('counts the click with its location, and the checkout it starts', () => {
        mocks.auth = { status: 'Authenticated', user: member(SubscriptionTier.Free) };
        renderPage();

        fireEvent.click(join());

        expect(mocks.trackEvent).toHaveBeenCalledWith(
            EventType.SenseiReviewCtaClick,
            expect.objectContaining({ cta: 'join', location }),
        );
        expect(mocks.trackEvent).toHaveBeenCalledWith(
            EventType.SenseiReviewCheckoutStart,
            expect.objectContaining({ tier: SubscriptionTier.GameReview, location }),
        );
    });
});

describe('a Sensei Review member', () => {
    it('sees their plan on the card, a link to their team area and nothing to buy', () => {
        mocks.auth = { status: 'Authenticated', user: member(SubscriptionTier.GameReview, true) };
        renderPage();
        leaveHero();

        expect(card('Sensei Review').getByText('This is your plan.')).toBeInTheDocument();
        expect(
            card('Sensei Review').getByText('You are already on Sensei Review.'),
        ).toBeInTheDocument();
        expect(
            card('Sensei Review').getByRole('link', { name: 'Go to your review team' }),
        ).toHaveAttribute('href', '/profile?view=classes');
        expect(card('Workshops').getByText('Included in your plan.')).toBeInTheDocument();
        expect(pricing().queryAllByRole('button', { name: /^Join/ })).toEqual([]);
        expect(stickyBar()).toBeNull();
    });
});

describe('Workshops card', () => {
    it('starts Workshops checkout at the picked interval', () => {
        mocks.auth = { status: 'Authenticated', user: member(SubscriptionTier.Free) };
        renderPage();
        const join = () => card('Workshops').getByRole('button', { name: 'Join Workshops' });

        fireEvent.click(join());
        expect(mocks.onSubscribe).toHaveBeenLastCalledWith(
            SubscriptionTier.Lecture,
            'month',
            USD(75),
        );

        fireEvent.click(pricing().getByRole('button', { name: 'Yearly' }));
        fireEvent.click(join());
        expect(mocks.onSubscribe).toHaveBeenLastCalledWith(
            SubscriptionTier.Lecture,
            'year',
            USD(67),
        );
    });

    it('sends a logged-out buyer to sign up with Workshops saved', () => {
        renderPage();

        fireEvent.click(card('Workshops').getByRole('button', { name: 'Join Workshops' }));

        expect(mocks.push).toHaveBeenCalledWith(SIGNUP);
        expect(window.localStorage.getItem('classLanding.pendingCheckout')).toContain(
            SubscriptionTier.Lecture,
        );
    });

    it('waits while the login state loads', () => {
        mocks.auth = { status: 'Loading', user: undefined };
        renderPage();

        expect(card('Workshops').getByRole('button', { name: 'Join Workshops' })).toBeDisabled();
    });

    it('tells a Workshops member it is included in their plan', () => {
        mocks.auth = { status: 'Authenticated', user: member(SubscriptionTier.Lecture, true) };
        renderPage();

        expect(card('Workshops').getByText('Included in your plan.')).toBeInTheDocument();
        expect(card('Workshops').queryByRole('button')).toBeNull();
    });
});

describe('sticky bar', () => {
    it('stays away until the visitor is past the hero', () => {
        renderPage();
        expect(stickyBar()).toBeNull();

        scroll(ANCHORS.hero, true);
        expect(stickyBar()).toBeNull();

        leaveHero();
        expect(stickyBar()).not.toBeNull();
    });

    it.each([
        ['a wide screen, where they are pinned, it waits for the steps to pass', 1440, true],
        ['a phone, where they are stacked, it stays up beside the steps', 375, false],
    ])('on %s', (_, width, waits) => {
        setViewport({ width, height: 812 });
        renderPage();
        leaveHero();

        scroll(ANCHORS.howItWorks, true);
        expect(stickyBar() === null).toBe(waits);

        scroll(ANCHORS.howItWorks, false);
        expect(stickyBar()).not.toBeNull();
    });

    it.each([
        ['the pricing section', ANCHORS.pricing],
        ['the final call to join', ANCHORS.finalCta],
    ])('steps aside at %s and comes back after it', (_, id) => {
        renderPage();
        leaveHero();

        scroll(id, true);
        expect(stickyBar()).toBeNull();

        scroll(id, false);
        expect(stickyBar()).not.toBeNull();
    });
});
