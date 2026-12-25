import { ExamCard } from '@/components/exams/ExamCard';
import { PuzzleBaseCard } from '@/components/puzzles/base/PuzzleBaseCard';
import { KingIcon, QueenIcon, RookIcon } from '@/style/ChessIcons';
import { Bolt, EmojiEvents, Hardware, Visibility, VisibilityOff } from '@mui/icons-material';
import { Chip, Container, Grid, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';

/**
 * Renders a simple landing page that directs users to the different types of exams
 * (tactics, polgar, endgame, etc).
 */
export default function ExamLandingPage() {
    const t = useTranslations('exams.landing');
    return (
        <Container maxWidth='lg' sx={{ py: 5 }}>
            <Typography variant='h5' sx={{ mb: 2 }}>
                {t('tacticsTrainers')}
            </Typography>
            <Grid container rowSpacing={2} columnSpacing={2}>
                <ExamCard
                    name={t('puzzleRush')}
                    description={t('allRatings')}
                    href='/puzzles/rush'
                    icon={Bolt}
                    badge={<Chip label={t('beta')} color='success' />}
                />

                <ExamCard
                    name={t('tacticsForger')}
                    description={t('allRatings')}
                    href='/tactics-forger'
                    icon={Hardware}
                    badge={<Chip label={t('beta')} color='success' />}
                />

                <ExamCard
                    name={t('checkmatePuzzles')}
                    description={t('allRatings')}
                    href='/puzzles/checkmate'
                    icon={KingIcon}
                />

                <ExamCard
                    name={t('tacticsTests')}
                    description={t('allRatings')}
                    href='/tests/tactics'
                    icon={QueenIcon}
                />

                <ExamCard
                    name={t('endgameTests')}
                    description={t('allRatings')}
                    href='/tests/endgame'
                    icon={RookIcon}
                />

                <PuzzleBaseCard />
            </Grid>

            <Typography variant='h5' sx={{ mt: 5, mb: 2 }}>
                {t('drills')}
            </Typography>
            <Grid container rowSpacing={2} columnSpacing={2}>
                <ExamCard
                    name='Visualization Training'
                    description={t('allRatings')}
                    href='/dojo-drills'
                    icon={VisibilityOff}
                    badge={<Chip label={t('beta')} color='success' />}
                />

                <ExamCard
                    name={t('squareColorDrill')}
                    description={t('allRatings')}
                    href='/puzzles/square-colors'
                    icon={Visibility}
                />

                <ExamCard
                    name='Mate in One Visualization Drill'
                    description='All Ratings'
                    href='/puzzles/mate-in-one'
                    icon={EmojiEvents}
                />
            </Grid>
        </Container>
    );
}
