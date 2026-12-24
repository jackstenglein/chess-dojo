import { Box } from '@mui/material';
import { useTranslations } from 'next-intl';
import { BarRow, MONTHS } from './barRows';
import { BarList, ChartBlock, PostmortemSection, StatList, TwoColumns } from './PageParts';
import { usePercentileStats } from './Percentiles';
import { SectionProps } from './section';
import { DOJO } from './wrapped/tokens';

function gameRow(label: string, published = 0, unpublished = 0): BarRow {
    return {
        label,
        text: String(published + unpublished),
        parts: [
            { value: published, color: DOJO.white },
            { value: unpublished, color: DOJO.outline },
        ],
    };
}

const GameSection = ({ review }: SectionProps) => {
    const t = useTranslations('profile.yearReview.games');
    const data = review.total.games;
    const totalPercentiles = usePercentileStats({
        cohort: review.currentCohort,
        percentile: data.total.percentile,
        cohortPercentile: data.total.cohortPercentile,
        description: t('totalGamesDescription'),
    });
    const publishedPercentiles = usePercentileStats({
        cohort: review.currentCohort,
        percentile: data.published.percentile,
        cohortPercentile: data.published.cohortPercentile,
        description: t('publishedGamesDescription'),
    });
    const legend = [
        { label: t('published'), color: DOJO.white },
        { label: t('unpublished'), color: DOJO.outline },
    ];

    return (
        <PostmortemSection title={t('intro')}>
            <TwoColumns>
                <StatList
                    stats={[
                        { label: t('totalGames'), value: data.total.value },
                        ...totalPercentiles,
                    ]}
                />
                <StatList
                    stats={[
                        { label: t('publishedGames'), value: data.published.value },
                        ...publishedPercentiles,
                    ]}
                />
            </TwoColumns>
            <Box sx={{ mt: 6 }}>
                <TwoColumns>
                    <ChartBlock title={t('byResult')}>
                        <BarList
                            legend={legend}
                            rows={[
                                gameRow(t('win'), data.win?.value, data.winHidden),
                                gameRow(t('draw'), data.draw?.value, data.drawHidden),
                                gameRow(t('loss'), data.loss?.value, data.lossHidden),
                                gameRow(t('analysis'), data.analysis?.value, data.analysisHidden),
                            ]}
                        />
                    </ChartBlock>
                    <ChartBlock title={t('byMonth')}>
                        <BarList
                            legend={legend}
                            rows={MONTHS.map(([label, key]) =>
                                gameRow(
                                    label,
                                    data.byPeriod?.[key],
                                    data.byPeriod?.[`${key}-hidden`],
                                ),
                            )}
                        />
                    </ChartBlock>
                </TwoColumns>
            </Box>
        </PostmortemSection>
    );
};

export default GameSection;
