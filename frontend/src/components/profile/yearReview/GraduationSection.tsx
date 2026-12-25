import { compareCohorts } from '@/database/user';
import CohortIcon from '@/scoreboard/CohortIcon';
import { Stack } from '@mui/material';
import { useTranslations } from 'next-intl';
import { PostmortemSection } from './PageParts';
import { SectionProps } from './section';

const GraduationSection = ({ review }: SectionProps) => {
    const t = useTranslations('profile.yearReview.graduations');

    if (!review.graduations || review.graduations.length === 0) {
        return null;
    }

    const count = review.graduations.length;

    const sorted = [...new Set(review.graduations)].sort(compareCohorts);

    return (
        <PostmortemSection
            title={t('headerLine', { period: review.period, count })}
            lead={t('congratulationsBelts', { count })}
        >
            <Stack direction='row' sx={{ flexWrap: 'wrap', gap: 2 }}>
                {sorted.map((cohort) => (
                    <CohortIcon key={cohort} cohort={cohort} size={96} />
                ))}
            </Stack>
        </PostmortemSection>
    );
};

export default GraduationSection;
