import { RequirementCategory } from '@/database/requirement';

/** The order training plan categories are listed in, in the full plan and the week's progress bars. */
export const CATEGORY_ORDER: string[] = [
    RequirementCategory.Welcome,
    RequirementCategory.Games,
    RequirementCategory.Tactics,
    RequirementCategory.Opening,
    RequirementCategory.Middlegames,
    RequirementCategory.Endgame,
    RequirementCategory.Graduation,
    RequirementCategory.NonDojo,
];

/** A category's position in CATEGORY_ORDER, with unknown categories last. */
export function categoryRank(category: string): number {
    const i = CATEGORY_ORDER.indexOf(category);
    return i < 0 ? CATEGORY_ORDER.length : i;
}
