import { copyProblems, member, mocks, renderPage, setViewport } from './harness';

import { EventType } from '@/analytics/events';
import { priceDataByCurrency } from '@/upsell/PriceMatrix';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { savePendingCheckout } from '../../class/classLead';
import { REVIEW_TEAMS as CLASS_TEAMS } from '../../class/content';
import { HERO } from '../content/hero';
import { CAPTION_LINES, CLIP_LENGTH } from '../display/game';
import { captionAt } from '../display/useHeroSequence';
import { PAGE_META } from '../content/metadata';
import { ANCHORS, REVIEW_TEAMS, SENSEI_REVIEW, WORKSHOPS } from '../content/shared';
import { signupCta } from '../navCta';

function hero() {
    return within(screen.getByRole('region', { name: /A GM or IM reviews your games/ }));
}

function heroJoin() {
    return hero().getByRole('button', { name: 'Join Sensei Review' });
}

describe('Join Sensei Review, from the hero', () => {
    it('sends a logged-out visitor to sign up and remembers the plan', () => {
        renderPage();

        fireEvent.click(heroJoin());

        expect(mocks.push).toHaveBeenCalledWith('/signup?redirectUri=%2Fsensei-review');
        expect(mocks.onSubscribe).not.toHaveBeenCalled();
        expect(window.localStorage.getItem('classLanding.pendingCheckout')).toContain(
            'GAME_REVIEW',
        );
    });

    it('resumes checkout once after sign up, for the plan and interval picked', async () => {
        savePendingCheckout(SubscriptionTier.GameReview, 'year');
        mocks.auth = { status: 'Authenticated', user: member(SubscriptionTier.Free) };

        const { unmount } = renderPage();

        await waitFor(() => expect(mocks.onSubscribe).toHaveBeenCalledTimes(1));
        expect(mocks.onSubscribe).toHaveBeenCalledWith(SubscriptionTier.GameReview, 'year', {
            currency: 'USD',
            value: 180,
        });
        expect(window.localStorage.getItem('classLanding.pendingCheckout')).toBeNull();

        // Coming back to the page later starts nothing.
        unmount();
        renderPage();
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(mocks.onSubscribe).toHaveBeenCalledTimes(1);
    });

    it('waits while the login state loads', () => {
        mocks.auth = { status: 'Loading', user: undefined };
        renderPage();

        expect(heroJoin()).toBeDisabled();
    });

    it.each([
        ['a free member', member(SubscriptionTier.Free)],
        ['a Core member', member(SubscriptionTier.Basic, true)],
        ['a Workshops member, as an upgrade', member(SubscriptionTier.Lecture, true)],
    ])('starts a monthly Sensei Review checkout for %s', (_, user) => {
        mocks.auth = { status: 'Authenticated', user };
        renderPage();

        fireEvent.click(heroJoin());

        expect(mocks.onSubscribe).toHaveBeenCalledTimes(1);
        expect(mocks.onSubscribe).toHaveBeenCalledWith(SubscriptionTier.GameReview, 'month', {
            currency: 'USD',
            value: 200,
        });
        expect(mocks.push).not.toHaveBeenCalled();
    });

    it('sends a member billed outside Stripe to their subscription settings', () => {
        mocks.auth = {
            status: 'Authenticated',
            user: { ...member(SubscriptionTier.Lecture), paymentInfo: { customerId: 'WIX' } },
        };
        renderPage();

        fireEvent.click(heroJoin());

        expect(mocks.push).toHaveBeenCalledWith('/profile/edit#subscription');
        expect(mocks.onSubscribe).not.toHaveBeenCalled();
    });

    it('tells a Sensei Review member they are in and links to their team area', () => {
        mocks.auth = { status: 'Authenticated', user: member(SubscriptionTier.GameReview, true) };
        renderPage();

        expect(hero().queryByRole('button', { name: 'Join Sensei Review' })).toBeNull();
        expect(hero().getByText('You are already on Sensei Review.')).toBeInTheDocument();
        expect(hero().getByRole('link', { name: 'Go to your review team' })).toHaveAttribute(
            'href',
            '/profile?view=classes',
        );
    });
});

describe('hero', () => {
    it('shows the finished display under reduced motion: three lines and the marked mistake', () => {
        setViewport({ reducedMotion: true });
        renderPage();

        for (const line of HERO.lines) {
            expect(screen.getAllByText(line).length).toBeGreaterThan(0);
        }
        expect(screen.getAllByText('Bg5??').length).toBeGreaterThan(0);
        expect(
            screen.getAllByText('And then here I think you started losing your mind.').length,
        ).toBeGreaterThan(0);
    });

    it('captions Jesse in whole lines, each from the moment he starts it', () => {
        const [first, second, last] = CAPTION_LINES.map((line) => line.text);

        expect(captionAt(0)).toBe(first);
        expect(captionAt(3.4)).toBe(first);
        expect(captionAt(3.5)).toBe(second);
        expect(second).toBe('But this is fine. That’s still okay.');
        expect(captionAt(6.6)).toBe(second);
        expect(captionAt(6.7)).toBe(last);
        expect(captionAt(CLIP_LENGTH - 0.01)).toBe(last);
        expect(last).toBe('And then here I think you started losing your mind.');
    });

    it('shows the text and both actions before the display has played anything', () => {
        renderPage();

        expect(hero().getByRole('heading', { level: 1 })).toHaveTextContent(
            'A GM or IM reviews your games.',
        );
        expect(heroJoin()).toBeEnabled();
        expect(hero().getByRole('button', { name: 'Watch a full review' })).toBeEnabled();
        expect(screen.queryByText('Bg5??')).toBeNull();
    });

    it('takes "Watch a full review" to the sample review', () => {
        renderPage();
        const sample = document.getElementById(ANCHORS.sampleReview);
        expect(sample).not.toBeNull();

        fireEvent.click(hero().getByRole('button', { name: 'Watch a full review' }));

        expect(mocks.trackEvent).toHaveBeenCalledWith(
            EventType.SenseiReviewCtaClick,
            expect.objectContaining({ cta: 'watch', location: 'hero' }),
        );
    });
});

describe('how it works', () => {
    it('lists the five steps as buttons when the track is pinned', () => {
        renderPage();
        const section = within(screen.getByRole('region', { name: 'One week on a review team' }));

        expect(section.getAllByRole('button').map((button) => button.textContent)).toEqual([
            expect.stringContaining('Join a team at your rating'),
            expect.stringContaining('Spar and follow your plan'),
            expect.stringContaining('Two review calls a week'),
            expect.stringContaining('Your turn'),
            expect.stringContaining('Every team’s recordings'),
        ]);
    });

    it('stacks the five steps on a phone, each scene marked as an example', () => {
        setViewport({ width: 375, height: 812 });
        renderPage();
        const section = within(screen.getByRole('region', { name: 'One week on a review team' }));

        expect(section.getAllByRole('heading', { level: 3 })).toHaveLength(5);
        expect(section.getAllByText('Example')).toHaveLength(5);
        expect(section.queryAllByRole('button')).toHaveLength(0);
    });
});

describe('page shell', () => {
    it('renders every section in spec order', () => {
        renderPage();
        const ids = Object.values(ANCHORS);
        const found = [...document.querySelectorAll('[id]')]
            .map((element) => element.id)
            .filter((id) => (ids as string[]).includes(id));

        expect(found).toEqual(ids);
    });

    it('counts the page view with the campaign that brought the visitor', () => {
        window.history.replaceState(null, '', '/sensei-review?utm_source=meta&utm_campaign=ask');
        renderPage();

        expect(mocks.trackEvent).toHaveBeenCalledWith(EventType.SenseiReviewView, {
            utm_source: 'meta',
            utm_campaign: 'ask',
        });
    });

    it('counts a hero join with its location, and the checkout it starts', () => {
        mocks.auth = { status: 'Authenticated', user: member(SubscriptionTier.Free) };
        renderPage();

        fireEvent.click(heroJoin());

        expect(mocks.trackEvent).toHaveBeenCalledWith(
            EventType.SenseiReviewCtaClick,
            expect.objectContaining({ cta: 'join', location: 'hero' }),
        );
        expect(mocks.trackEvent).toHaveBeenCalledWith(
            EventType.SenseiReviewCheckoutStart,
            expect.objectContaining({
                tier: SubscriptionTier.GameReview,
                interval: 'month',
                location: 'hero',
            }),
        );
    });

    it('keeps the copy guardrails on the whole page', () => {
        setViewport({ reducedMotion: true });
        const { container } = renderPage();

        expect(copyProblems(container.textContent ?? '')).toEqual([]);
    });

    it('catches the copy a section must never ship', () => {
        expect(copyProblems('Join Team Morphy')).toEqual(['"Join Team"']);
        expect(copyProblems('It is like your own coach.')).toEqual(['"your own coach"']);
        expect(copyProblems('Your turn comes every 10 weeks.')).toEqual([
            'a number of weeks next to "turn"',
        ]);
    });
});

describe('site nav', () => {
    it('sells Sensei Review on this page only', () => {
        expect(signupCta('/sensei-review', 'Sign up')).toEqual({
            label: 'Join Sensei Review',
            href: '#join',
        });
        expect(signupCta('/class', 'Sign up')).toEqual({ label: 'Sign up', href: '/signup' });
    });
});

describe('page facts', () => {
    it('charges what the prices page charges', () => {
        const usd = priceDataByCurrency.USD;
        expect(SENSEI_REVIEW.price).toEqual(usd[SubscriptionTier.GameReview]);
        expect(WORKSHOPS.price).toEqual(usd[SubscriptionTier.Lecture]);
    });

    it('uses the review teams and bands of /class', () => {
        const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
        expect(REVIEW_TEAMS.map(({ name, band }) => ({ name, band })).sort(byName)).toEqual(
            [...CLASS_TEAMS].sort(byName),
        );
    });

    it('has its own title and description, inside search limits', () => {
        expect(PAGE_META.title).toMatch(/Sensei Review/);
        expect(PAGE_META.title.length).toBeLessThanOrEqual(60);
        expect(PAGE_META.description.length).toBeLessThanOrEqual(155);
    });
});
