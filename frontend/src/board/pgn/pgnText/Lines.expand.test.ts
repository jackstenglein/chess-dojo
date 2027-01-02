import { describe, expect, it } from 'vitest';
import { defaultPgnVariationExpanded } from './Lines';

describe('defaultPgnVariationExpanded', () => {
    it('keeps the existing even-depth expansion for ordinary games', () => {
        expect(defaultPgnVariationExpanded({ depth: 0, forceExpansion: false })).toBe(true);
        expect(defaultPgnVariationExpanded({ depth: 1, forceExpansion: false })).toBe(true);
        expect(defaultPgnVariationExpanded({ depth: 2, forceExpansion: false })).toBe(true);
        expect(defaultPgnVariationExpanded({ depth: 3, forceExpansion: false })).toBe(false);
        expect(defaultPgnVariationExpanded({ depth: 4, forceExpansion: false })).toBe(true);
    });

    it('expands only depth-0 siblings when collapsing deep variations', () => {
        expect(
            defaultPgnVariationExpanded({
                depth: 0,
                forceExpansion: false,
                collapseDeepVariations: true,
            }),
        ).toBe(true);
        expect(
            defaultPgnVariationExpanded({
                depth: 1,
                forceExpansion: false,
                collapseDeepVariations: true,
            }),
        ).toBe(false);
        expect(
            defaultPgnVariationExpanded({
                depth: 4,
                forceExpansion: false,
                collapseDeepVariations: true,
            }),
        ).toBe(false);
    });

    it('always expands the current line', () => {
        expect(
            defaultPgnVariationExpanded({
                depth: 5,
                forceExpansion: true,
                collapseDeepVariations: true,
            }),
        ).toBe(true);
    });
});
