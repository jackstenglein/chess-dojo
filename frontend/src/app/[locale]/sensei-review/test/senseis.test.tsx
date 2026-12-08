import { renderPage, setViewport } from './harness';

import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { REVIEW_TEAMS } from '../content/shared';

const SENSEIS = [
    'GM Jesse Kraai',
    'GM Josh Friedel',
    'GM Eugene Perelshteyn',
    'IM Kostya Kavutskiy',
    'IM Tatev Abrahamyan',
    'IM David Pruess',
];

function section() {
    return screen.getByRole('region', { name: 'Six senseis teach at ChessDojo' });
}

function senseis() {
    return within(section());
}

const teaches = (name: string) => senseis().getByRole('button', { name: `What ${name} teaches` });
const workshops = (name: string) => senseis().queryByRole('list', { name: `What ${name} teaches` });
/** The open list, to look inside. Throws when the list is closed. */
const open = (name: string) =>
    within(senseis().getByRole('list', { name: `What ${name} teaches` }));

describe('senseis', () => {
    it('shows all six senseis with their title, their photo and one line', () => {
        renderPage();

        for (const name of SENSEIS) {
            expect(senseis().getByRole('heading', { name })).toBeInTheDocument();
            expect(senseis().getByRole('img', { name })).toBeInTheDocument();
        }
        expect(
            senseis().getByText('He became a GM in 2007 by consistently examining his games.'),
        ).toBeInTheDocument();
        expect(
            senseis().getByText('Part of the bronze-winning US team at the 2008 Olympiad.'),
        ).toBeInTheDocument();
    });

    it('opens what a sensei teaches on a tap, one sensei at a time', () => {
        setViewport({ width: 375, height: 812 });
        renderPage();
        expect(workshops('GM Jesse Kraai')).toBeNull();

        fireEvent.click(teaches('GM Jesse Kraai'));

        expect(teaches('GM Jesse Kraai')).toHaveAttribute('aria-expanded', 'true');
        const list = open('GM Jesse Kraai');
        expect(list.getByText('Logical Chess Move by Move')).toBeInTheDocument();
        expect(list.getByText('Tactics Bootcamp')).toBeInTheDocument();

        fireEvent.click(teaches('IM David Pruess'));

        expect(workshops('GM Jesse Kraai')).toBeNull();
        expect(
            open('IM David Pruess').getByText("David's Guide to The Najdorf"),
        ).toBeInTheDocument();

        fireEvent.click(teaches('IM David Pruess'));

        expect(workshops('IM David Pruess')).toBeNull();
    });

    it('opens on keyboard focus and closes on Escape', () => {
        renderPage();

        fireEvent.focus(teaches('IM Tatev Abrahamyan'));

        expect(open('IM Tatev Abrahamyan').getByText('Attacking 101')).toBeInTheDocument();

        fireEvent.keyDown(teaches('IM Tatev Abrahamyan'), { key: 'Escape' });

        expect(workshops('IM Tatev Abrahamyan')).toBeNull();
    });

    it('does not say which sensei leads which review team', () => {
        renderPage();
        for (const sensei of SENSEIS) {
            fireEvent.click(teaches(sensei));
            for (const team of REVIEW_TEAMS) {
                expect(section()).not.toHaveTextContent(team.name);
            }
        }
    });
});
