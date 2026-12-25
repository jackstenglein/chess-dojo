import { RatingSystem, formatRatingSystem } from '@/database/user';
import { YearReviewRatingData } from '@/database/yearReview';
import { Box, Stack } from '@mui/material';
import { useTranslations } from 'next-intl';
import { ReactNode } from 'react';
import { PostmortemSection, SectionTitle } from '../PageParts';
import { readReviewEndDate } from '../reviewEnd';
import { SectionProps } from '../section';
import { DOJO } from '../wrapped/tokens';
import RatingCard from './RatingCard';

const RatingsSection = ({ review }: SectionProps) => {
    const t = useTranslations('profile.yearReview.ratings');
    const tRating = useTranslations('enums.ratingSystem');

    const preferred = review.ratings
        ? Object.entries(review.ratings).find((data) => data[1].isPreferred)
        : undefined;

    const bold = (chunks: ReactNode) => (
        <Box component='strong' sx={{ fontWeight: 600, color: DOJO.white }}>
            {chunks}
        </Box>
    );

    function getDescription(system: RatingSystem, data: YearReviewRatingData): React.ReactNode {
        if (data.ratingChange === 0) {
            return t.rich('descriptionSame', {
                system: formatRatingSystem(system, tRating),
                current: data.currentRating.value,
                bold,
            });
        } else if (data.ratingChange > 0) {
            return t.rich('descriptionUp', {
                system: formatRatingSystem(system, tRating),
                startRating: data.startRating,
                currentRating: data.currentRating.value,
                ratingChange: data.ratingChange,
                bold,
            });
        } else {
            return t.rich('descriptionDown', {
                system: formatRatingSystem(system, tRating),
                startRating: data.startRating,
                currentRating: data.currentRating.value,
                bold,
            });
        }
    }

    if (!preferred) {
        return <PostmortemSection title={t('intro')} lead={t('noRatings')} />;
    }

    const others = Object.entries(review.ratings || {}).filter(
        ([system]) => system !== preferred[0],
    );
    const card = (system: string, data: YearReviewRatingData) => (
        <RatingCard
            key={system}
            cohort={review.currentCohort}
            system={system as RatingSystem}
            data={data}
            period={review.period}
            endDate={readReviewEndDate(review)}
        />
    );

    return (
        <PostmortemSection
            title={t('intro')}
            lead={getDescription(preferred[0] as RatingSystem, preferred[1])}
        >
            {card(preferred[0], preferred[1])}
            {others.length > 0 ? (
                <Stack spacing={6} sx={{ mt: { xs: 7, md: 10 } }}>
                    <SectionTitle>{t('otherRatingsIntro')}</SectionTitle>
                    {others.map(([system, data]) => card(system, data))}
                </Stack>
            ) : null}
        </PostmortemSection>
    );
};

export default RatingsSection;
