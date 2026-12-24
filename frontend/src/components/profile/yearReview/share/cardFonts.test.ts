import { describe, expect, it } from 'vitest';
import { CARD_FONT_FALLBACK, withCardFallback } from './cardFonts';

describe('withCardFallback', () => {
    it('keeps each face of a next/font family list as its own family', () => {
        // next/font gives the face and its metric fallback in one string.
        expect(withCardFallback("'Anton', 'Anton Fallback'")).toBe(
            `Anton, "Anton Fallback", ${CARD_FONT_FALLBACK}`,
        );
    });

    it('puts the first face first, so the canvas can load it by name', () => {
        const family = withCardFallback("'Barlow Condensed', 'Barlow Condensed Fallback'");
        expect(family.split(',')[0]?.trim()).toBe('"Barlow Condensed"');
    });

    it('leaves a hashed production family unquoted', () => {
        expect(withCardFallback('__Anton_1a2b3c')).toBe(`__Anton_1a2b3c, ${CARD_FONT_FALLBACK}`);
    });

    it('returns only the fallback for an empty family', () => {
        expect(withCardFallback('  ')).toBe(CARD_FONT_FALLBACK);
    });
});
