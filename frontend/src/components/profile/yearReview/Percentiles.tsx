import { useTranslations } from 'next-intl';
import { PostmortemStat } from './PageParts';

/** One decimal, as a percent. */
export function formatPercentile(percentile: number): string {
    return `${Math.round(10 * percentile) / 10}%`;
}

/** The two percentiles that follow a total: all members, then the member's cohort. */
export function usePercentileStats({
    cohort,
    percentile,
    cohortPercentile,
    description,
}: {
    cohort: string;
    percentile: number;
    cohortPercentile: number;
    description: string;
}): PostmortemStat[] {
    const t = useTranslations('profile.yearReview.percentiles');
    return [
        {
            label: t('percentile'),
            value: formatPercentile(percentile),
            help: t('percentileTooltip', { description }),
        },
        {
            label: t('cohortPercentile'),
            value: formatPercentile(cohortPercentile),
            help: t('cohortPercentileTooltip', { cohort, description }),
        },
    ];
}
