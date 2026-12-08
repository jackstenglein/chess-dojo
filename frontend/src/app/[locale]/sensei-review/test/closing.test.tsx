import { member, mocks, renderPage, setViewport } from './harness';

import { EventType } from '@/analytics/events';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { fireEvent, isInaccessible, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { FAQ } from '../content/faq';
import { FINAL_CTA } from '../content/finalCta';
import { SENSEIS } from '../content/senseis';
import { Testimonial, TESTIMONIALS } from '../content/testimonials';

const TESTIMONIALS_SECTION = { name: TESTIMONIALS.headline };
/** The flags are literal `true` in the content file; a test may pull a quote. */
const quotes: Testimonial[] = TESTIMONIALS.items;
const faq = () => within(screen.getByRole('region', { name: FAQ.headline }));
const finalCta = () => within(screen.getByRole('region', { name: FINAL_CTA.headline }));

describe('testimonials', () => {
    afterEach(() => quotes.forEach((item) => (item.approved = true)));

    it('shows every approved quote word for word, with the member’s name', () => {
        setViewport({ reducedMotion: true });
        renderPage();

        const section = within(screen.getByRole('region', TESTIMONIALS_SECTION));
        const figures = section.getAllByRole('figure');
        expect(figures).toHaveLength(quotes.length);
        quotes.forEach((item, index) => {
            expect(figures[index]).toHaveTextContent(item.quote);
            expect(figures[index]).toHaveTextContent(item.name);
            expect(figures[index]).toHaveTextContent(item.context);
        });
    });

    it('is absent with fewer than two approved', () => {
        quotes[1].approved = false;
        renderPage();

        expect(screen.queryByRole('region', TESTIMONIALS_SECTION)).toBeNull();
        expect(screen.queryByText(quotes[0].name)).toBeNull();
    });
});

describe('FAQ', () => {
    it('asks the eight questions in order, each a button under its own heading', () => {
        renderPage();

        const questions = faq().getAllByRole('heading', { level: 3 });
        expect(questions.map((heading) => heading.textContent)).toEqual([
            'Can I cancel?',
            'How is my team chosen?',
            'When does my team meet?',
            'What if I miss a call?',
            'When is my turn?',
            'What does the sensei look at?',
            'Do I need to be a strong player?',
            'How does it compare with private coaching?',
        ]);
        for (const heading of questions) {
            expect(within(heading).getByRole('button')).toHaveAttribute('aria-expanded');
        }
    });

    it('opens and closes an item with the keyboard', async () => {
        const user = userEvent.setup();
        renderPage();
        const { question, answer } = FAQ.items[4];
        const button = faq().getByRole('button', { name: question });

        expect(button).toHaveAttribute('aria-expanded', 'false');
        expect(isInaccessible(faq().getByText(answer))).toBe(true);

        button.focus();
        await user.keyboard('{Enter}');

        expect(button).toHaveAttribute('aria-expanded', 'true');
        expect(isInaccessible(faq().getByText(answer))).toBe(false);

        await user.keyboard(' ');

        expect(button).toHaveAttribute('aria-expanded', 'false');
    });

    it('opens and closes an item with a click, and leaves the others as they were', async () => {
        const user = userEvent.setup();
        renderPage();
        const [first, second] = FAQ.items;
        const button = faq().getByRole('button', { name: second.question });

        await user.click(button);

        expect(isInaccessible(faq().getByText(second.answer))).toBe(false);
        expect(isInaccessible(faq().getByText(first.answer))).toBe(false);

        await user.click(button);

        expect(isInaccessible(faq().getByText(second.answer))).toBe(true);
    });
});

describe('final CTA', () => {
    it('starts checkout for a logged-in free visitor and counts the click', () => {
        mocks.auth = { status: 'Authenticated', user: member(SubscriptionTier.Free) };
        renderPage();

        expect(finalCta().getByText(FINAL_CTA.priceLine)).toBeInTheDocument();
        fireEvent.click(finalCta().getByRole('button', { name: 'Join Sensei Review' }));

        expect(mocks.onSubscribe).toHaveBeenCalledWith(SubscriptionTier.GameReview, 'month', {
            currency: 'USD',
            value: 200,
        });
        expect(mocks.trackEvent).toHaveBeenCalledWith(
            EventType.SenseiReviewCtaClick,
            expect.objectContaining({ cta: 'join', location: 'final-cta' }),
        );
    });

    it('shows the six senseis, named for a screen reader', () => {
        renderPage();

        const faces = finalCta().getByRole('img', { name: /Jesse Kraai/ });
        for (const sensei of SENSEIS.senseis) {
            expect(faces).toHaveAccessibleName(expect.stringContaining(sensei.fullName));
        }
    });

    it('offers a Sensei Review member their team, with no price', () => {
        mocks.auth = { status: 'Authenticated', user: member(SubscriptionTier.GameReview, true) };
        renderPage();

        expect(finalCta().getByRole('link', { name: 'Go to your review team' })).toBeVisible();
        expect(finalCta().queryByText(FINAL_CTA.priceLine)).toBeNull();
    });
});
