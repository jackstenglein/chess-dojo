import { renderPage } from './harness';

import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { COMPARISON } from '../content/comparison';

function comparison() {
    return screen.getByRole('region', { name: 'Sensei Review or private coaching' });
}

/** The two answers of one row: private coaching first, then Sensei Review. */
function answers(rowLabel: string) {
    const row = within(comparison()).getByRole('row', { name: new RegExp(`^${rowLabel}`) });
    const [privateCoaching, senseiReview] = within(row).getAllByRole('cell');
    return { privateCoaching, senseiReview };
}

describe('comparison with private coaching', () => {
    afterEach(() => {
        COMPARISON.showRateFootnote = false;
    });

    it('is a table with private coaching and Sensei Review as its two columns', () => {
        renderPage();

        const table = within(comparison()).getByRole('table', {
            name: 'Private coaching and Sensei Review compared on six rows',
        });
        expect(
            within(table)
                .getAllByRole('columnheader')
                .map((header) => header.textContent),
        ).toEqual(['Private coaching', 'Sensei Review']);
        expect(
            within(table)
                .getAllByRole('rowheader')
                .map((header) => header.textContent),
        ).toEqual([
            'How you pay',
            'Players at your level',
            'What gets reviewed',
            'Learning from other reviews',
            'Training between reviews',
            'The hour is all yours',
        ]);
    });

    it('says in words that private coaching wins the row about the hour', () => {
        renderPage();

        const hour = answers('The hour is all yours');
        expect(hour.privateCoaching).toHaveTextContent('Yes. Every minute is about your chess.');
        expect(hour.privateCoaching).toHaveTextContent('Wins this row');
        expect(hour.senseiReview).toHaveTextContent('Shared with your team.');
        expect(hour.senseiReview).not.toHaveTextContent('Wins this row');
    });

    it('says in words that Sensei Review wins the other rows', () => {
        renderPage();

        const pay = answers('How you pay');
        expect(pay.senseiReview).toHaveTextContent('One monthly price, with live classes included');
        expect(pay.senseiReview).toHaveTextContent('Wins this row');
        expect(pay.privateCoaching).not.toHaveTextContent('Wins this row');
        expect(within(comparison()).getAllByText(/Wins this row/)).toHaveLength(6);
    });

    it('shows no hourly rate until the footnote is switched on', () => {
        const { unmount } = renderPage();
        expect(comparison()).not.toHaveTextContent(/\$|\d{3}/);
        unmount();

        COMPARISON.showRateFootnote = true;
        renderPage();
        expect(comparison()).toHaveTextContent('A private hour with a US GM costs about $150-200.');
    });
});
