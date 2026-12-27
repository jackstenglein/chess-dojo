import { getChartData, getMemberLink } from '@/components/profile/stats/RatingCard';
import { RatingHistoryChart } from '@/components/profile/stats/RatingHistoryChart';
import { ratingEndLabel } from '@/components/profile/yearReview/reviewEnd';
import { RatingSystem, formatRatingSystem, getNormalizedRating, isCustom } from '@/database/user';
import { YearReviewRatingData } from '@/database/yearReview';
import { OpenInNew } from '@mui/icons-material';
import { Box, Link, Stack } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { PostmortemStat, StatList } from '../PageParts';
import { formatPercentile } from '../Percentiles';
import { DOJO } from '../wrapped/tokens';
import { BODY_FAMILY, bodySx, condensedSx } from '../wrapped/type';

interface RatingCardProps {
    cohort: string;
    system: RatingSystem;
    data: YearReviewRatingData;
    period: string;
    /** Set when the review carries an end date. Otherwise the card uses its year map. */
    endDate?: string | null;
}

const RatingCard: React.FC<RatingCardProps> = ({
    cohort,
    system,
    data,
    period,
    endDate = null,
}) => {
    const t = useTranslations('profile.yearReview.ratingCard');
    const tRating = useTranslations('enums.ratingSystem');
    const locale = useLocale();
    const endDateByPeriod = useMemo<Record<string, string>>(
        () => ({
            '2025': t('endDate2025'),
            '2024': t('endDate2024'),
            '2023': t('endDate2023'),
        }),
        [t],
    );
    const endLabel = ratingEndLabel(
        period,
        endDateByPeriod,
        endDate,
        t('endOfPeriod', { period }),
        locale,
    );
    const historyData = useMemo(() => {
        const historyData = getChartData(
            data.history,
            data.currentRating.value,
            t('ratingChartLabel'),
        );
        const year = parseInt(period);
        const chartEnd = `${year + 1}-01-07`;

        let startIdx =
            historyData[0]?.data.findIndex((v) => v.date.toISOString() >= `${period}-01-01`) - 1;
        if (startIdx < 0) {
            startIdx = 0;
        }

        let lastIdx: number | undefined = historyData[0]?.data.findIndex(
            (v) => v.date.toISOString() >= chartEnd,
        );
        if (lastIdx < 0) {
            lastIdx = undefined;
        }

        historyData[0].data = historyData[0].data.slice(startIdx, lastIdx);
        return historyData;
    }, [data, period, t]);

    const change = t('change');
    const stats: PostmortemStat[] = [
        { label: t('jan1', { period }), value: data.startRating },
        { label: endLabel, value: data.currentRating.value },
        {
            label: change,
            value: data.ratingChange > 0 ? `+${data.ratingChange}` : data.ratingChange,
        },
    ];
    if (!isCustom(system)) {
        const name = formatRatingSystem(system, tRating);
        stats.push(
            {
                label: t('normalized'),
                value: Math.round(getNormalizedRating(data.currentRating.value, system)),
                help: t('normalizedTooltip'),
            },
            {
                label: t('percentile'),
                value: formatPercentile(data.currentRating.percentile),
                help: data.isPreferred
                    ? t('percentileTooltipPreferred')
                    : t('percentileTooltipNonPreferred', { system: name }),
            },
            {
                label: t('cohortPercentile'),
                value: formatPercentile(data.currentRating.cohortPercentile),
                help: data.isPreferred
                    ? t('cohortPercentileTooltipPreferred', { cohort })
                    : t('cohortPercentileTooltipNonPreferred', { cohort, system: name }),
            },
        );
    }

    return (
        <Box sx={{ width: 1, pt: 3, borderTop: `1px solid ${DOJO.hairline}` }}>
            <Stack direction='row' sx={{ alignItems: 'baseline', flexWrap: 'wrap', gap: 1.5 }}>
                <Box component='h3' sx={{ ...condensedSx, fontSize: { xs: 28, md: 32 } }}>
                    {formatRatingSystem(system, tRating)}
                </Box>
                {data.username ? (
                    <Link
                        target='_blank'
                        rel='noopener noreferrer'
                        href={getMemberLink(system, data.username)}
                        sx={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 0.5,
                            fontFamily: BODY_FAMILY,
                            fontSize: 18,
                            color: '#90caf9',
                        }}
                    >
                        {data.username}
                        <OpenInNew sx={{ fontSize: 16 }} />
                    </Link>
                ) : null}
                {data.isPreferred ? (
                    <Box component='span' sx={{ ...bodySx, fontSize: 15 }}>
                        {t('preferred')}
                    </Box>
                ) : null}
            </Stack>
            <Box sx={{ mt: 3 }}>
                <StatList stats={stats} accent={data.ratingChange > 0 ? change : ''} />
            </Box>
            <Box
                sx={{
                    height: 300,
                    mt: 3,
                    '& .MuiLineElement-root, & .MuiLineChart-line': { stroke: DOJO.white },
                }}
            >
                <RatingHistoryChart
                    data={historyData[0]?.data ?? []}
                    label={historyData[0]?.label}
                />
            </Box>
        </Box>
    );
};

export default RatingCard;
