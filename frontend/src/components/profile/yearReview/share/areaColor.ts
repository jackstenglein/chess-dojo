import { RequirementCategory } from '@/database/requirement';
import { CategoryColors } from '@/style/ThemeProvider';
import { DOJO } from '../wrapped/tokens';

/**
 * The site's own color for a training area, the same one the profile charts use.
 * No area (the All-Rounder) is the brand orange. An area the site does not know is its neutral gray.
 */
export function areaColor(category: string | null): string {
    if (category === null) {
        return DOJO.orange;
    }
    if (Object.hasOwn(CategoryColors, category)) {
        return CategoryColors[category as RequirementCategory];
    }
    return CategoryColors[RequirementCategory.NonDojo];
}
