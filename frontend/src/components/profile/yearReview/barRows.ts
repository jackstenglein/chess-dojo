import { ScoreCategories } from '@/components/profile/activity/activity';
import { RequirementCategory } from '@/database/requirement';
import { YearReviewDataSection } from '@/database/yearReview';
import { CategoryColors } from '@/style/ThemeProvider';
import { DOJO } from './wrapped/tokens';

export interface BarRow {
    label: string;
    /** The figure as it is written beside the bar. */
    text: string;
    /** The bar, in one part or stacked. */
    parts: { value: number; color: string }[];
}

type Format = (value: number) => string;

const MAX_TASKS = 10;

export const MONTHS: [label: string, key: string][] = [
    ['Jan', '01'],
    ['Feb', '02'],
    ['Mar', '03'],
    ['Apr', '04'],
    ['May', '05'],
    ['June', '06'],
    ['July', '07'],
    ['Aug', '08'],
    ['Sep', '09'],
    ['Oct', '10'],
    ['Nov', '11'],
    ['Dec', '12'],
];

export function categoryRows(
    data: YearReviewDataSection,
    format: Format,
    nonDojo = false,
): BarRow[] {
    const categories = [RequirementCategory.Welcome, ...ScoreCategories];
    if (nonDojo) {
        categories.push(RequirementCategory.NonDojo);
    }
    return categories.map((category) => {
        const value = data.byCategory?.[category] || 0;
        return {
            label: category,
            text: format(value),
            parts: [{ value, color: CategoryColors[category] }],
        };
    });
}

/** Twelve months, the biggest one in orange. */
export function monthRows(data: YearReviewDataSection, format: Format): BarRow[] {
    const values = MONTHS.map(([, key]) => data.byPeriod?.[key] || 0);
    const most = Math.max(...values);
    const best = most > 0 ? values.indexOf(most) : -1;
    return MONTHS.map(([label], index) => ({
        label,
        text: format(values[index]),
        parts: [{ value: values[index], color: index === best ? DOJO.orange : DOJO.outline }],
    }));
}

/** The ten biggest tasks, without the ones that have nothing logged. */
export function taskRows(data: YearReviewDataSection, format: Format): BarRow[] {
    return Object.entries(data.byTask ?? {})
        .filter(([, value]) => value > 0)
        .sort((lhs, rhs) => rhs[1] - lhs[1])
        .slice(0, MAX_TASKS)
        .map(([label, value]) => ({
            label,
            text: format(value),
            parts: [{ value, color: DOJO.outline }],
        }));
}
