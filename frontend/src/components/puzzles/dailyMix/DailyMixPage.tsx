'use client';

import { checkDailyMix, getDailyMixHistory, getDailyMixSet } from '@/api/dojoDrillsApi';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { AuthStatus, useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import LoadingPage from '@/loading/LoadingPage';
import {
    DAILY_MIX_INCREMENT_MS,
    DAILY_MIX_KINDS,
    DAILY_MIX_LEVELS,
    DAILY_MIX_LIMIT_MS,
    DAILY_MIX_SIZE,
    DAILY_MIX_START,
    dailyMixDates,
    DailyMixHistory,
    DailyMixRecord,
    DailyMixSet,
    GetDailyMixSetRequest,
    getDailyMixSetSchema,
    localDate,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { ArrowBack } from '@mui/icons-material';
import {
    Box,
    Button,
    Card,
    CardActionArea,
    CardContent,
    Container,
    IconButton,
    Paper,
    Stack,
    Typography,
} from '@mui/material';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { formatDay, formatPercent, formatTime, KIND_TEXT, LEVEL_TEXT } from './dailyMixText';
import { getGuestAnswers, getGuestRecords, setGuestAnswers } from './guestSets';
import { Leaderboard } from './Leaderboard';
import { PlaySet } from './PlaySet';
import { ReviewSet } from './ReviewSet';

/** How many past days are listed at first, and how many more each time. */
const DAYS_SHOWN = 14;

/** The clock of a set the way chess players write it, minutes+seconds: 10+30. */
const CLOCK = `${DAILY_MIX_LIMIT_MS / 60_000}+${DAILY_MIX_INCREMENT_MS / 1000}`;

const setHref = ({ date, level }: GetDailyMixSetRequest) =>
    `/daily-mix?date=${date}&level=${level}`;

/**
 * Daily Mix: three sets of 8 puzzles every day, half tactical and half positional. Which is
 * which is only shown once a set is finished. Everyone can play, but only members' answers are
 * saved and count for the leaderboard. ?date=2026-12-27&level=easy opens a set.
 */
export function DailyMixPage() {
    const { status } = useAuth();
    const params = useSearchParams();
    if (status === AuthStatus.Loading) return <LoadingPage />;

    const set = getDailyMixSetSchema.safeParse(Object.fromEntries(params));
    return (
        <Container maxWidth='lg' sx={{ py: { xs: 2, md: 4 } }}>
            {set.success ? (
                <SetView key={`${set.data.date}-${set.data.level}`} {...set.data} />
            ) : (
                <Home />
            )}
        </Container>
    );
}

/** Loads a set, and shows it to play or, once it is finished, to review. */
function SetView({ date, level }: GetDailyMixSetRequest) {
    const signedIn = useAuth().status === AuthStatus.Authenticated;
    const request = useRequest();
    const { onStart, onSuccess, onFailure } = request;
    const [set, setSet] = useState<DailyMixSet>();

    useEffect(() => {
        onStart();
        const load = signedIn
            ? getDailyMixSet({ date, level })
            : checkDailyMix({
                  date,
                  level,
                  answers: getGuestAnswers({ date, level }).map(({ move, ms }) => ({ move, ms })),
              });
        load.then(({ data }) => {
            setSet(data);
            onSuccess();
        }).catch(onFailure);
    }, [date, level, signedIn, onStart, onSuccess, onFailure]);

    const onAnswer = useCallback(
        (next: DailyMixSet) => {
            if (!signedIn) setGuestAnswers(next);
            setSet(next);
        },
        [signedIn],
    );

    return (
        <Stack sx={{ gap: { xs: 1.5, md: 3 } }}>
            <Stack direction='row' sx={{ alignItems: 'center', gap: 1 }}>
                <IconButton component={Link} href='/daily-mix' aria-label='Back to Daily Mix'>
                    <ArrowBack />
                </IconButton>
                <Typography variant='h6' component='h1'>
                    {LEVEL_TEXT[level].name} · {formatDay(date)}
                </Typography>
            </Stack>
            {!set && !request.isFailure() && <LoadingPage />}
            {set &&
                (set.review ? (
                    <ReviewSet set={set} review={set.review} />
                ) : (
                    <PlaySet set={set} onAnswer={onAnswer} />
                ))}
            <RequestSnackbar request={request} />
        </Stack>
    );
}

/** Today's sets, lifetime scores and past days. */
function Home() {
    const signedIn = useAuth().status === AuthStatus.Authenticated;
    const request = useRequest<DailyMixHistory>();
    const { onStart, onSuccess, onFailure } = request;
    const [days, setDays] = useState(DAYS_SHOWN);
    /** Today is missing until the first day has begun. */
    const [dates] = useState(() => dailyMixDates(localDate(new Date())));
    const today = dates.at(0);
    const past = dates.slice(1);
    const [guestSets] = useState(() => getGuestRecords(dates));

    useEffect(() => {
        if (!signedIn) return;
        onStart();
        getDailyMixHistory()
            .then(({ data }) => onSuccess(data))
            .catch(onFailure);
    }, [signedIn, onStart, onSuccess, onFailure]);

    if (signedIn && !request.data && !request.isFailure()) return <LoadingPage />;
    const { lifetime } = request.data ?? {};
    const sets = signedIn ? request.data?.sets : guestSets;
    const recordOf = (set: GetDailyMixSetRequest) =>
        sets?.find((s) => s.date === set.date && s.level === set.level);

    return (
        <Stack sx={{ gap: 5 }}>
            <Box>
                <Typography variant='h4' component='h1' sx={{ fontWeight: 700 }}>
                    Daily Mix
                </Typography>
                <Typography sx={{ color: 'text.secondary' }}>
                    {today ? formatDay(today, true) : `Starts ${formatDay(DAILY_MIX_START, true)}`}
                </Typography>
                {today && (
                    <Box
                        sx={{
                            mt: 2,
                            display: 'grid',
                            gap: 2,
                            gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
                        }}
                    >
                        {DAILY_MIX_LEVELS.map((level) => {
                            const set = { date: today, level };
                            const record = recordOf(set);
                            return (
                                <Card key={level}>
                                    <CardActionArea component={Link} href={setHref(set)}>
                                        <CardContent sx={{ py: 3 }}>
                                            <Typography variant='h5' sx={{ fontWeight: 600 }}>
                                                {LEVEL_TEXT[level].name}
                                            </Typography>
                                            <Typography sx={{ color: 'text.secondary', mb: 2 }}>
                                                {LEVEL_TEXT[level].range} · {CLOCK}
                                            </Typography>
                                            <Typography
                                                variant='h6'
                                                component='p'
                                                sx={{
                                                    color: isDone(record)
                                                        ? 'inherit'
                                                        : 'primary.main',
                                                }}
                                            >
                                                {statusOf(record) ?? 'Play'}
                                            </Typography>
                                        </CardContent>
                                    </CardActionArea>
                                </Card>
                            );
                        })}
                    </Box>
                )}
            </Box>

            {dates.length > 0 && <Leaderboard dates={dates} />}

            {lifetime && lifetime.sets > 0 && (
                <Box>
                    <Typography variant='h5' sx={{ mb: 1.5 }}>
                        Lifetime
                    </Typography>
                    <Box
                        sx={{
                            display: 'grid',
                            gap: 2,
                            gridTemplateColumns: 'repeat(2, 1fr)',
                        }}
                    >
                        {DAILY_MIX_KINDS.map((kind) => (
                            <Paper key={kind} variant='outlined' sx={{ p: 2.5 }}>
                                <Typography sx={{ color: 'text.secondary' }}>
                                    {KIND_TEXT[kind]}
                                </Typography>
                                <Typography variant='h4' component='p' sx={{ fontWeight: 700 }}>
                                    {formatPercent(lifetime[kind])}
                                </Typography>
                                <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                                    {lifetime[kind].correct} of {lifetime[kind].total}
                                </Typography>
                            </Paper>
                        ))}
                    </Box>
                </Box>
            )}

            {past.length > 0 && (
                <Box>
                    <Typography variant='h5' sx={{ mb: 1.5 }}>
                        Past days
                    </Typography>
                    <Stack sx={{ gap: 1 }}>
                        {past.slice(0, days).map((date) => (
                            <Box
                                key={date}
                                sx={{
                                    display: 'grid',
                                    alignItems: 'center',
                                    gap: 1,
                                    gridTemplateColumns: '4rem repeat(3, 1fr)',
                                }}
                            >
                                <Typography>{formatDay(date)}</Typography>
                                {DAILY_MIX_LEVELS.map((level) => {
                                    const record = recordOf({ date, level });
                                    return (
                                        <Button
                                            key={level}
                                            component={Link}
                                            href={setHref({ date, level })}
                                            variant={isDone(record) ? 'contained' : 'outlined'}
                                            color={isDone(record) ? 'success' : 'inherit'}
                                            sx={{ textTransform: 'none', px: 1 }}
                                        >
                                            {LEVEL_TEXT[level].name}
                                            {record && ` ${record.correct}/${record.answered}`}
                                        </Button>
                                    );
                                })}
                            </Box>
                        ))}
                    </Stack>
                    {past.length > days && (
                        <Button sx={{ mt: 1 }} onClick={() => setDays(days + DAYS_SHOWN)}>
                            Show more
                        </Button>
                    )}
                </Box>
            )}
            <RequestSnackbar request={request} />
        </Stack>
    );
}

const isDone = (record?: DailyMixRecord) => record?.answered === DAILY_MIX_SIZE;

/** How far a set is: the score and time once finished, else how many puzzles are done. */
function statusOf(record?: DailyMixRecord): string | undefined {
    if (!record) return undefined;
    return isDone(record)
        ? `${record.correct}/${DAILY_MIX_SIZE} · ${formatTime(record.ms)}`
        : `Continue ${record.answered}/${DAILY_MIX_SIZE}`;
}
