import { Stack } from '@mui/material';
import { useTranslations } from 'next-intl';
import { categoryRows, monthRows, taskRows } from './barRows';
import { BarList, ChartBlock, PostmortemSection, StatList, TwoColumns } from './PageParts';
import { usePercentileStats } from './Percentiles';
import { SectionProps } from './section';

const formatPoints = (value: number) => String(Math.round(100 * value) / 100);

const DojoPointSection = ({ review }: SectionProps) => {
    const t = useTranslations('profile.yearReview.dojoPoints');
    const data = review.total.dojoPoints;
    const tasks = taskRows(data, formatPoints);
    const percentiles = usePercentileStats({
        cohort: review.currentCohort,
        percentile: data.total.percentile,
        cohortPercentile: data.total.cohortPercentile,
        description: t('percentileDescription'),
    });

    return (
        <PostmortemSection title={t('title')}>
            <TwoColumns>
                <Stack spacing={5}>
                    <StatList
                        stats={[
                            { label: t('totalPoints'), value: formatPoints(data.total.value) },
                            ...percentiles,
                        ]}
                    />
                    <ChartBlock title={t('byMonth')}>
                        <BarList rows={monthRows(data, formatPoints)} />
                    </ChartBlock>
                </Stack>
                <Stack spacing={5}>
                    <ChartBlock title={t('byCategory')}>
                        <BarList rows={categoryRows(data, formatPoints)} />
                    </ChartBlock>
                    {tasks.length > 0 && (
                        <ChartBlock title={t('top10Tasks')}>
                            <BarList rows={tasks} under />
                        </ChartBlock>
                    )}
                </Stack>
            </TwoColumns>
        </PostmortemSection>
    );
};

export default DojoPointSection;
