import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '~/messages/en.json';
import { JanuaryJourney } from './JanuaryJourney';

vi.mock('@/components/landing/fonts', () => {
    const font = { style: { fontFamily: 'test-font' } };
    return { anton: font, barlow: font, barlowCondensed: font };
});

const starterSteps = messages.profile.trainingPlan.starter.steps;

afterEach(cleanup);

describe('JanuaryJourney', () => {
    it('lists the training plan’s own Starter Plan steps, in its order', () => {
        renderWithIntl(<JanuaryJourney onCta={() => undefined} />);

        const list = within(screen.getByRole('list'));
        const titles = list.getAllByRole('heading', { level: 3 }).map((step) => step.textContent);
        // A free account has no master game step, and January is free.
        expect(titles).toEqual([
            'Complete the Welcome to the Dojo tasks',
            'Do one run of Dojo Rush',
            'Complete 1 Endgame Algorithm',
            'Play 1 classical game',
            'Annotate 1 game',
        ]);
        expect(list.getByText(starterSteps.annotateGame.description)).toBeInTheDocument();
    });

    it('shows the finished plan and a free February before any animation runs', () => {
        renderWithIntl(<JanuaryJourney onCta={() => undefined} />);

        const journey = screen.getByTestId('january-journey');
        expect(journey).toHaveTextContent('5of 5');
        expect(journey).toHaveTextContent('$0');
        expect(journey).toHaveTextContent('All done by January 31, then pick any plan.');
    });

    it('sends the reader on to the plans', () => {
        const onCta = vi.fn();
        renderWithIntl(<JanuaryJourney onCta={onCta} />);
        fireEvent.click(screen.getByRole('button', { name: 'Join free' }));
        expect(onCta).toHaveBeenCalledOnce();
    });
});
