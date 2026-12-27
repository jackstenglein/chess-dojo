import { formatTime } from '@/database/requirement';
import { Box, Stack } from '@mui/material';
import { useTranslations } from 'next-intl';
import { categoryRows, monthRows, taskRows } from './barRows';
import { BarList, ChartBlock, PostmortemSection, StatList, TwoColumns } from './PageParts';
import { usePercentileStats } from './Percentiles';
import { SectionProps } from './section';

const TimeSection = ({ review }: SectionProps) => {
    const t = useTranslations('profile.yearReview.time');
    const tCommon = useTranslations('common');
    const format = (value: number) => formatTime(value, tCommon);
    const data = review.total.minutesSpent;
    const tasks = taskRows(data, format);
    const percentiles = usePercentileStats({
        cohort: review.currentCohort,
        percentile: data.total.percentile,
        cohortPercentile: data.total.cohortPercentile,
        description: t('totalTimeDescription'),
    });

    return (
        <PostmortemSection title={t('intro')}>
            <StatList
                stats={[{ label: t('totalTime'), value: format(data.total.value) }, ...percentiles]}
            />
            <Box sx={{ mt: 6 }}>
                <TwoColumns>
                    {tasks.length > 0 && (
                        <ChartBlock title={t('top10Tasks')}>
                            <BarList rows={tasks} under />
                        </ChartBlock>
                    )}
                    <Stack spacing={5}>
                        <ChartBlock title={t('byCategory')}>
                            <BarList rows={categoryRows(data, format, true)} />
                        </ChartBlock>
                        <ChartBlock title={t('byMonth')}>
                            <BarList rows={monthRows(data, format)} />
                        </ChartBlock>
                    </Stack>
                </TwoColumns>
            </Box>
        </PostmortemSection>
    );
};

export default TimeSection;
