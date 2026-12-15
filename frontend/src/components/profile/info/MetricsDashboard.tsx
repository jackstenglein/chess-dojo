import { usePuzzleRushBests } from '@/components/puzzles/rush/usePuzzleRushBests';
import { RatingSystem, User, formatRatingSystem, getSystemCurrentRating } from '@/database/user';
import { calculateTacticsRating } from '@/exams/view/exam';
import { Help } from '@mui/icons-material';
import { Card, CardContent, Grid, Stack, SxProps, Tooltip, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';

interface MetricsDashboardProps {
    user: User;
    sx?: SxProps;
}

const MetricsDashboard: React.FC<MetricsDashboardProps> = ({ user, sx }) => {
    const dojoRushBests = usePuzzleRushBests(user.username);
    const t = useTranslations('profile.info');
    const tRating = useTranslations('enums.ratingSystem');
    const tacticsRating = calculateTacticsRating(user, dojoRushBests.data?.allTime?.score);

    return (
        <Card variant='outlined' sx={sx}>
            <CardContent>
                <Typography variant='h6' sx={{ mb: 2 }}>
                    {t('metrics')}
                </Typography>

                <Grid
                    container
                    sx={{
                        justifyContent: 'center',
                        rowGap: 1,
                        columnGap: 1,
                    }}
                >
                    <Grid
                        size={{
                            xs: 12,
                            sm: 4,
                            md: 3,
                        }}
                        sx={{
                            display: 'flex',
                            justifyContent: 'center',
                        }}
                    >
                        <Stack
                            direction='row'
                            sx={{
                                alignItems: 'center',
                            }}
                        >
                            <Typography>{t('tacticsRating')}</Typography>

                            <Tooltip title={t('tacticsRatingTooltip')}>
                                <Help fontSize='small' sx={{ color: 'text.secondary' }} />
                            </Tooltip>
                            <Typography
                                sx={{
                                    ml: 1,
                                    fontWeight: 'bold',
                                }}
                            >
                                {Math.round(10 * tacticsRating.overall) / 10}
                            </Typography>
                        </Stack>
                    </Grid>

                    {Object.values(RatingSystem).map((rs) => {
                        const currentRating = getSystemCurrentRating(user, rs);

                        if (currentRating <= 0) {
                            return null;
                        }

                        return (
                            <Grid
                                key={rs}
                                size={{
                                    xs: 12,
                                    sm: 4,
                                    md: 3,
                                }}
                                sx={{
                                    display: 'flex',
                                    justifyContent: 'center',
                                }}
                            >
                                <Stack
                                    direction='row'
                                    sx={{
                                        alignItems: 'center',
                                    }}
                                >
                                    <Typography>{formatRatingSystem(rs, tRating)}</Typography>

                                    <Typography
                                        sx={{
                                            ml: 1,
                                            fontWeight: 'bold',
                                        }}
                                    >
                                        {currentRating}
                                    </Typography>
                                </Stack>
                            </Grid>
                        );
                    })}
                </Grid>
            </CardContent>
        </Card>
    );
};

export default MetricsDashboard;
