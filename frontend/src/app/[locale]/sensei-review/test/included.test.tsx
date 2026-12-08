import { renderPage, scrollIntoView, setViewport } from './harness'; // must be the first import

import { act, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CORE_OFFER, LIBRARY, WORKSHOPS_OFFER } from '../../class/content';
import { ANCHORS } from '../content/shared';

const section = () => screen.getByRole('region', { name: 'Everything else your plan includes' });
const included = () => within(section());

describe('everything else your plan includes', () => {
    it('sits between what members say and the plans', () => {
        renderPage();

        const after = (id: string) => {
            const anchor = document.getElementById(id);
            if (!anchor) {
                throw new Error(`no section #${id}`);
            }
            return Boolean(
                anchor.compareDocumentPosition(section()) & Node.DOCUMENT_POSITION_FOLLOWING,
            );
        };
        expect(after(ANCHORS.testimonials)).toBe(true);
        expect(after(ANCHORS.pricing)).toBe(false);
    });

    it('shows every line of the Workshops and Core offers, in the words of /class', () => {
        renderPage();

        [...WORKSHOPS_OFFER.items, ...CORE_OFFER.items].forEach((line) => {
            expect(included().getByText(line.title)).toBeTruthy();
        });
        expect(included().getByText('Everything in Workshops')).toBeTruthy();
    });

    it('says what the plans and the courses are worth, with the date the prices were checked', () => {
        renderPage();

        [
            '$804 a year on its own',
            '$144 a year on its own',
            '$520 in the shop',
            '$225 in the shop',
            'Shop prices checked Nov 7, 2026.',
        ].forEach((value) => expect(included().getByText(value)).toBeTruthy());
    });

    it('shows the class covers and the training plan, not a drawing', () => {
        renderPage();

        expect(included().getByRole('img', { name: /live classes: Attacking 101/ })).toBeTruthy();
        expect(
            included().getByRole('img', {
                name: new RegExp(`${LIBRARY.courses} recorded courses`),
            }),
        ).toBeTruthy();
        expect(included().getByRole('img', { name: /training plan on a phone/ })).toBeTruthy();
    });

    it('marks the line the visitor has scrolled to, and only that one', () => {
        renderPage();
        const openings = included().getByRole('heading', { name: 'All opening courses' });

        act(() => scrollIntoView(openings));

        const current = section().querySelectorAll('[aria-current="true"]');
        expect(current).toHaveLength(1);
        expect(current[0].contains(openings)).toBe(true);
    });

    it('shows everything at once under reduced motion and on a phone', () => {
        setViewport({ width: 375, height: 812, reducedMotion: true });
        renderPage();

        expect(included().getAllByRole('heading', { level: 4 })).toHaveLength(6);
        expect(included().getByText('$520 in the shop')).toBeTruthy();
    });
});
