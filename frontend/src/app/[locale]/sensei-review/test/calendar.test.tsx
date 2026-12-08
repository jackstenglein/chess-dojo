import { mocks, renderPage, setViewport } from './harness'; // must be the first import

import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CALENDAR } from '../content/calendar';
import { PRODUCTION_CALENDAR } from '../schedule/productionCalendar';

// The week is built in the zone of the machine that runs the tests, so nothing here names a
// day or an hour. The exact times are checked at the buildWeek seam.

function calendar() {
    return within(screen.getByRole('region', { name: CALENDAR.headline }));
}

const event = (name: RegExp) => calendar().findByRole('button', { name });

const TEAMS = [
    ['Team Morphy', '0-800'],
    ['Team Anderssen', '800-1300'],
    ['Team Steinitz', '800-1300'],
    ['Team Lasker', '1300-1600'],
    ['Team Capablanca', '1600-2000'],
    ['Team Alekhine', '2000+'],
];

/** Checks the team rows: six teams by rating, each with the day and time of its two calls. */
async function expectEveryTeam() {
    const rows = within(await calendar().findByRole('list', { name: /review teams/ }));
    const teams = rows.getAllByRole('listitem');

    expect(teams).toHaveLength(6);
    TEAMS.forEach(([name, band], index) => {
        const team = within(teams[index]);
        expect(team.getByText(name)).toBeTruthy();
        expect(team.getByText(band)).toBeTruthy();
        for (const label of [CALENDAR.labels.peerReview, CALENDAR.labels.senseiReview]) {
            const when = team.getByText(label).parentElement?.textContent;
            expect(when).toMatch(new RegExp(`^${label}\\w+day\\d+:\\d\\d [AP]M$`));
        }
    });
}

describe('calendar', () => {
    it('shows the recorded week with its note when the calendar request fails', async () => {
        mocks.listEvents.mockRejectedValue(new Error('calendar down'));
        renderPage();

        expect(await calendar().findByText(CALENDAR.fallbackNote)).toBeTruthy();
        const peer = await event(/Peer review: Team Morphy peer review/);
        const sensei = await event(/Sensei review: Team Morphy sensei review/);
        expect(within(peer).getByText(CALENDAR.labels.peerReview)).toBeTruthy();
        expect(within(sensei).getByText(CALENDAR.labels.senseiReview)).toBeTruthy();
        await expectEveryTeam();
    });

    it('shows every team and the whole live week without the note, and names the time zone', async () => {
        mocks.listEvents.mockResolvedValue(PRODUCTION_CALENDAR);
        renderPage();

        await expectEveryTeam();
        const workshop = await event(/Workshop: Calculation, IM Kostya Kavutskiy$/);
        expect(within(workshop).getByText(CALENDAR.labels.workshop)).toBeTruthy();
        expect(calendar().queryByText(CALENDAR.fallbackNote)).toBeNull();
        expect(calendar().getByText(/Times are shown in your time zone: \S+/)).toBeTruthy();
        expect(calendar().getAllByRole('button')).toHaveLength(18);
    });

    it('names each event by day, time, kind and title, and describes it when opened', async () => {
        mocks.listEvents.mockResolvedValue(PRODUCTION_CALENDAR);
        renderPage();

        const review = await event(
            /^\w+day, \d+:\d\d [AP]M, Sensei review: Team Lasker sensei review$/,
        );
        expect(review.getAttribute('aria-expanded')).toBe('false');
        fireEvent.click(review);
        expect(review.getAttribute('aria-expanded')).toBe('true');
        expect(calendar().getByText(CALENDAR.details.senseiReview)).toBeTruthy();

        const workshop = await event(/Workshop: Tactics Bootcamp/);
        fireEvent.click(workshop);
        expect(review.getAttribute('aria-expanded')).toBe('false');
        expect(
            calendar().getByText(
                'A live class with GM Jesse Kraai. Recorded for the class library.',
            ),
        ).toBeTruthy();
    });

    it('marks now on today, under reduced motion too', async () => {
        setViewport({ reducedMotion: true });
        renderPage();

        expect(await calendar().findByText(CALENDAR.now)).toBeTruthy();
    });

    it('gives a phone every team, a day picker and the list of the chosen day', async () => {
        setViewport({ width: 375, height: 812 });
        mocks.listEvents.mockResolvedValue(PRODUCTION_CALENDAR);
        renderPage();

        await expectEveryTeam();
        const days = await calendar().findAllByRole('tab');
        expect(days).toHaveLength(7);
        expect(days.filter((day) => day.getAttribute('aria-selected') === 'true')).toHaveLength(1);

        let events = 0;
        for (const day of days) {
            fireEvent.click(day);
            const listed = within(calendar().getByRole('tabpanel')).queryAllByRole('button');
            events += listed.length;
            expect(calendar().queryByText(CALENDAR.empty) === null).toBe(listed.length > 0);
        }
        expect(events).toBe(18);
    });
});
