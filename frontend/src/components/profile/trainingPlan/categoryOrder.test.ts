import { RequirementCategory } from '@/database/requirement';
import { describe, expect, it } from 'vitest';
import { categoryRank } from './categoryOrder';

describe('categoryRank', () => {
    it('lists the opening right after tactics, before middlegames and endgames', () => {
        const order = [
            RequirementCategory.Endgame,
            RequirementCategory.Middlegames,
            RequirementCategory.Opening,
            RequirementCategory.Tactics,
            RequirementCategory.Games,
        ].sort((a, b) => categoryRank(a) - categoryRank(b));
        expect(order).toEqual([
            RequirementCategory.Games,
            RequirementCategory.Tactics,
            RequirementCategory.Opening,
            RequirementCategory.Middlegames,
            RequirementCategory.Endgame,
        ]);
    });

    it('puts unknown categories last', () => {
        expect(categoryRank('Something new')).toBeGreaterThan(
            categoryRank(RequirementCategory.NonDojo),
        );
    });
});
