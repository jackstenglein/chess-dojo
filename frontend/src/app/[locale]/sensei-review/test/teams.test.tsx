import { renderPage } from './harness'; // must be the first import

import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

function teams() {
    return within(screen.getByRole('region', { name: 'Six review teams, by rating' }));
}

/** The review teams of /class, lowest band first, and the namesake in each picture. */
const EXPECTED = [
    ['Morphy', '0-800', 'Paul Morphy'],
    ['Anderssen', '800-1300', 'Adolf Anderssen'],
    ['Steinitz', '800-1300', 'Wilhelm Steinitz'],
    ['Lasker', '1300-1600', 'Emanuel Lasker'],
    ['Capablanca', '1600-2000', 'José Raúl Capablanca'],
    ['Alekhine', '2000+', 'Alexander Alekhine'],
];

describe('teams', () => {
    it('shows the six teams in rating order, each with its band and its namesake', () => {
        renderPage();

        const cards = teams().getAllByRole('listitem');

        expect(cards).toHaveLength(6);
        EXPECTED.forEach(([team, band, namesake], index) => {
            const card = within(cards[index]);
            expect(card.getByRole('heading', { name: team })).toBeTruthy();
            expect(card.getByText(band)).toBeTruthy();
            expect(card.getByRole('img', { name: namesake })).toBeTruthy();
        });
    });

    it('prints no picture credit on the portraits', () => {
        renderPage();

        const section = screen.getByRole('region', { name: 'Six review teams, by rating' });
        expect(section.querySelector('figcaption')).toBeNull();
        expect(teams().queryByText(/Library|Museum|Bibliothèque/)).toBeNull();
    });

    it('says who places you, how big a team is, and that two teams share a level', () => {
        renderPage();

        expect(teams().getByText(/Staff place you on the team for your rating/)).toBeTruthy();
        expect(
            teams().getByText(/four to eight players and a private Discord channel/),
        ).toBeTruthy();
        expect(
            teams().getByText('Anderssen and Steinitz are two teams at the same level, 800-1300.'),
        ).toBeTruthy();
    });

    it('gives the visitor nothing to pick a team with', () => {
        renderPage();

        expect(teams().queryAllByRole('button')).toHaveLength(0);
        expect(teams().queryAllByRole('link')).toHaveLength(0);
    });
});
