'use client';

import NotFoundPage from '@/NotFoundPage';
import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { AuthStatus, useAuth, useFreeTier } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import { ScoreboardSummary } from '@/database/scoreboard';
import { dojoCohorts, User } from '@/database/user';
import { useRouter } from '@/hooks/useRouter';
import LoadingPage from '@/loading/LoadingPage';
import Avatar from '@/profile/Avatar';
import CohortIcon from '@/scoreboard/CohortIcon';
import { BullseyeIcon } from '@/style/BullseyeIcon';
import { RabbitIcon } from '@/style/RabbitIcon';
import { TurtleIcon } from '@/style/TurtleIcon';
import UpsellAlert from '@/upsell/UpsellAlert';
import { TimeManagementRating } from '@jackstenglein/chess-dojo-common/src/ratings/timeManagement';
import {
    Alert,
    Box,
    Chip,
    CircularProgress,
    Container,
    MenuItem,
    Paper,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo } from 'react';

export const TIME_MANAGEMENT_LEADERBOARD_MIN_GAMES = 20;
const IDEAL_PACE_RATING_THRESHOLD = 2500;

export interface TimeManagementLeaderboardEntry {
    rank: number;
    username: string;
    displayName: string;
    dojoCohort: string;
    currentRating: number;
    numGames: number;
    area: number;
}

function getTimeManagementRating(
    row: User | ScoreboardSummary,
): TimeManagementRating | undefined {
    if ('timeManagementRating' in row) {
        return row.timeManagementRating;
    }
    return undefined;
}

export function getTimeManagementLeaderboardEntries(
    rows: (User | ScoreboardSummary)[],
    minGames = TIME_MANAGEMENT_LEADERBOARD_MIN_GAMES,
): TimeManagementLeaderboardEntry[] {
    const eligible: Omit<TimeManagementLeaderboardEntry, 'rank'>[] = [];

    for (const row of rows) {
        const rating = getTimeManagementRating(row);
        if (!rating || (rating.numGames ?? 0) < minGames || rating.currentRating <= 0) {
            continue;
        }
        eligible.push({
            username: row.username,
            displayName: row.displayName || row.username,
            dojoCohort: row.dojoCohort,
            currentRating: rating.currentRating,
            numGames: rating.numGames,
            area: rating.area ?? 0,
        });
    }

    eligible.sort((a, b) => {
        if (b.currentRating !== a.currentRating) {
            return b.currentRating - a.currentRating;
        }
        if (b.numGames !== a.numGames) {
            return b.numGames - a.numGames;
        }
        return a.displayName.localeCompare(b.displayName);
    });

    return eligible.map((entry, index) => ({
        ...entry,
        rank: index + 1,
    }));
}

function PaceIndicator({ rating, area }: { rating: number; area: number }) {
    if (rating >= IDEAL_PACE_RATING_THRESHOLD) {
        return (
            <Chip
                size='small'
                variant='outlined'
                color='success'
                icon={<BullseyeIcon fontSize='small' />}
                label='Ideal'
            />
        );
    }
    if (area > 0) {
        return (
            <Chip
                size='small'
                variant='outlined'
                color='info'
                icon={<RabbitIcon fontSize='small' />}
                label='Too Fast'
            />
        );
    }
    if (area < 0) {
        return (
            <Chip
                size='small'
                variant='outlined'
                color='warning'
                icon={<TurtleIcon fontSize='small' />}
                label='Too Slow'
            />
        );
    }
    return null;
}

export function TimeManagementLeaderboardPage({ type }: { type?: string }) {
    const { user, status } = useAuth();

    if (status === AuthStatus.Loading) {
        return <LoadingPage />;
    }
    if (!user) {
        return <NotFoundPage />;
    }

    return <AuthTimeManagementLeaderboardPage user={user} type={type} />;
}

function AuthTimeManagementLeaderboardPage({ user, type }: { user: User; type?: string }) {
    const t = useTranslations('scoreboard');
    const isFreeTier = useFreeTier();
    const api = useApi();
    const router = useRouter();
    const dataRequest = useRequest<(User | ScoreboardSummary)[]>();

    const defaultCohort = dojoCohorts.includes(user.dojoCohort)
        ? user.dojoCohort
        : dojoCohorts[0];
    const isFullDojo = type === 'dojo';
    const isValidType = Boolean(type && (isFullDojo || dojoCohorts.includes(type)));
    const selectedCohort = isFullDojo ? defaultCohort : type || defaultCohort;

    useEffect(() => {
        if (!type) {
            router.replace(`/scoreboard/time-management/${defaultCohort}`);
        }
    }, [type, defaultCohort, router]);

    const dataReset = dataRequest.reset;
    useEffect(() => {
        if (type) {
            dataReset();
        }
    }, [type, dataReset]);

    useEffect(() => {
        if (type && isValidType && !dataRequest.isSent()) {
            dataRequest.onStart();
            api.getScoreboard(type)
                .then((data) => {
                    dataRequest.onSuccess(data);
                })
                .catch((err) => {
                    dataRequest.onFailure(err);
                });
        }
    }, [type, isValidType, dataRequest, api]);

    const entries = useMemo(
        () => getTimeManagementLeaderboardEntries(dataRequest.data ?? []),
        [dataRequest.data],
    );

    if (!type) {
        return null;
    }

    if (!isValidType) {
        return <NotFoundPage />;
    }

    const userGames = user.timeManagementRating?.numGames ?? 0;
    const showEligibilityNotice =
        !isFreeTier &&
        (isFullDojo || type === user.dojoCohort) &&
        userGames < TIME_MANAGEMENT_LEADERBOARD_MIN_GAMES;

    return (
        <Container maxWidth='lg' sx={{ pt: 4, pb: 4 }}>
            <RequestSnackbar request={dataRequest} />

            {isFreeTier && (
                <Stack sx={{ alignItems: 'center', mb: 3 }}>
                    <UpsellAlert>{t('freeTierMessage')}</UpsellAlert>
                </Stack>
            )}

            <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={2}
                sx={{
                    alignItems: { xs: 'stretch', sm: 'center' },
                    justifyContent: 'space-between',
                    mb: 3,
                }}
            >
                <Box>
                    <Typography variant='h5' sx={{ fontWeight: 700 }}>
                        Time Management Leaderboard
                    </Typography>
                    <Typography variant='body2' sx={{ color: 'text.secondary', mt: 0.5 }}>
                        Active subscribers with at least {TIME_MANAGEMENT_LEADERBOARD_MIN_GAMES}{' '}
                        rated games with clock timestamps.
                    </Typography>
                </Box>

                <Stack
                    direction='row'
                    spacing={1.5}
                    sx={{ alignItems: 'center', flexWrap: 'wrap' }}
                >
                    <ToggleButtonGroup
                        size='small'
                        exclusive
                        value={isFullDojo ? 'dojo' : 'cohort'}
                        onChange={(_e, next: 'cohort' | 'dojo' | null) => {
                            if (!next) {
                                return;
                            }
                            if (next === 'dojo') {
                                router.push('/scoreboard/time-management/dojo');
                            } else {
                                router.push(`/scoreboard/time-management/${selectedCohort}`);
                            }
                        }}
                        aria-label='Leaderboard scope'
                    >
                        <ToggleButton value='cohort'>Cohort</ToggleButton>
                        <ToggleButton value='dojo'>Full Dojo</ToggleButton>
                    </ToggleButtonGroup>

                    {!isFullDojo && (
                        <TextField
                            select
                            size='small'
                            label='Cohort'
                            value={selectedCohort}
                            onChange={(e) =>
                                router.push(`/scoreboard/time-management/${e.target.value}`)
                            }
                            sx={{ minWidth: 180 }}
                        >
                            {dojoCohorts.map((cohort) => (
                                <MenuItem key={cohort} value={cohort}>
                                    <CohortIcon
                                        cohort={cohort}
                                        sx={{ marginRight: '0.6em', verticalAlign: 'middle' }}
                                        tooltip=''
                                        size={22}
                                    />{' '}
                                    {cohort}
                                </MenuItem>
                            ))}
                        </TextField>
                    )}
                </Stack>
            </Stack>

            {showEligibilityNotice && (
                <Alert severity='info' sx={{ mb: 2 }}>
                    You currently have {userGames} / {TIME_MANAGEMENT_LEADERBOARD_MIN_GAMES} rated
                    games in your My Games folder. Add{' '}
                    {TIME_MANAGEMENT_LEADERBOARD_MIN_GAMES - userGames} more game
                    {TIME_MANAGEMENT_LEADERBOARD_MIN_GAMES - userGames === 1 ? '' : 's'} with
                    clock timestamps to qualify for the leaderboard.
                </Alert>
            )}

            <TableContainer component={Paper} variant='outlined'>
                {dataRequest.isLoading() ? (
                    <Stack sx={{ alignItems: 'center', py: 6 }}>
                        <CircularProgress />
                    </Stack>
                ) : entries.length === 0 ? (
                    <Stack sx={{ alignItems: 'center', py: 6, px: 2 }}>
                        <Typography variant='body1' sx={{ color: 'text.secondary' }}>
                            No active subscribers {isFullDojo ? 'in the Dojo' : `in ${type}`} have{' '}
                            {TIME_MANAGEMENT_LEADERBOARD_MIN_GAMES}+ rated games yet.
                        </Typography>
                    </Stack>
                ) : (
                    <Table size='medium'>
                        <TableHead>
                            <TableRow>
                                <TableCell sx={{ width: 72, fontWeight: 600 }}>Rank</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>Player</TableCell>
                                {isFullDojo && (
                                    <TableCell sx={{ fontWeight: 600 }}>Cohort</TableCell>
                                )}
                                <TableCell sx={{ fontWeight: 600 }}>
                                    Time Management Rating
                                </TableCell>
                                <TableCell align='right' sx={{ fontWeight: 600 }}>
                                    Rated Games
                                </TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {entries.map((entry) => {
                                const isCurrentUser = entry.username === user.username;
                                return (
                                    <TableRow
                                        key={entry.username}
                                        hover
                                        sx={
                                            isCurrentUser
                                                ? { bgcolor: 'action.selected' }
                                                : undefined
                                        }
                                    >
                                        <TableCell sx={{ fontWeight: 600 }}>
                                            #{entry.rank}
                                        </TableCell>
                                        <TableCell>
                                            <Stack
                                                direction='row'
                                                spacing={1.25}
                                                sx={{ alignItems: 'center' }}
                                            >
                                                <Avatar
                                                    username={entry.username}
                                                    displayName={entry.displayName}
                                                    size={28}
                                                />
                                                <Link
                                                    href={`/profile/${entry.username}`}
                                                    underline='hover'
                                                    sx={{
                                                        fontWeight: isCurrentUser ? 700 : 500,
                                                    }}
                                                >
                                                    {entry.displayName}
                                                </Link>
                                            </Stack>
                                        </TableCell>
                                        {isFullDojo && (
                                            <TableCell>
                                                <Stack
                                                    direction='row'
                                                    spacing={0.75}
                                                    sx={{ alignItems: 'center' }}
                                                >
                                                    <CohortIcon
                                                        cohort={entry.dojoCohort}
                                                        tooltip=''
                                                        size={20}
                                                    />
                                                    <Typography variant='body2'>
                                                        {entry.dojoCohort}
                                                    </Typography>
                                                </Stack>
                                            </TableCell>
                                        )}
                                        <TableCell>
                                            <Stack
                                                direction='row'
                                                spacing={1}
                                                sx={{ alignItems: 'center' }}
                                            >
                                                <Typography
                                                    variant='body2'
                                                    sx={{ fontWeight: 700 }}
                                                >
                                                    {entry.currentRating}
                                                </Typography>
                                                <PaceIndicator
                                                    rating={entry.currentRating}
                                                    area={entry.area}
                                                />
                                            </Stack>
                                        </TableCell>
                                        <TableCell align='right'>{entry.numGames}</TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                )}
            </TableContainer>
        </Container>
    );
}
