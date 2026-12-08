import './harness'; // first: it mocks the site fonts that palette.ts reaches through /class

import { describe, expect, it } from 'vitest';
import { REVIEW_TEAMS } from '../content/shared';
import { ACTION, contrast, GROUND, KIND, TEAM } from '../palette';

const COLOURS = { action: ACTION, ...KIND, ...TEAM };

describe('palette', () => {
    it('gives every review team a colour of its own', () => {
        const colours = REVIEW_TEAMS.map((team) => TEAM[team.name]);
        expect(new Set(colours).size).toBe(REVIEW_TEAMS.length);
    });

    it.each(Object.entries(COLOURS))(
        '%s passes WCAG AA as text on black, on a card, and under black text',
        (_, colour) => {
            expect(contrast(colour, GROUND.ink)).toBeGreaterThanOrEqual(4.5);
            expect(contrast(colour, GROUND.raised)).toBeGreaterThanOrEqual(4.5);
        },
    );

    it('keeps the raised surfaces neutral, with no blue tint', () => {
        for (const hex of [GROUND.raised, GROUND.raised2]) {
            const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
            expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(2);
        }
    });
});
