'use client';

import { checkDailyMix, getDailyMixHistory, getDailyMixSet } from '@/api/dojoDrillsApi';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { AuthStatus, useAuth } from '@/auth/Auth';
import { barlow } from '@/components/landing/fonts';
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
import { Box, Button, Container, IconButton, Stack, Typography } from '@mui/material';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { formatDay, formatPercent, KIND_TEXT, LEVEL_TEXT } from './dailyMixText';
import { getGuestAnswers, getGuestRecords, setGuestAnswers } from './guestSets';
import { boxSx, Leaderboard } from './Leaderboard';
import { CONDENSED, glossSx, headingSx, isDone, LEVEL_COLOR, LevelTile } from './LevelTile';
import { PlaySet } from './PlaySet';
import { ReviewSet } from './ReviewSet';

/** How many past days are listed at first, and how many more each time. */
const DAYS_SHOWN = 14;

/** How a set works. */
const INSTRUCTIONS = [
    '1 move per puzzle',
    `${DAILY_MIX_SIZE} puzzles per set, a mix of tactical and positional`,
    `${DAILY_MIX_LIMIT_MS / 60_000} minutes + ${DAILY_MIX_INCREMENT_MS / 1000} seconds`,
];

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
        <Stack
            sx={{
                gap: 4,
                maxWidth: 640,
                mx: 'auto',
                '& .MuiTypography-root': { fontFamily: barlow.style.fontFamily },
            }}
        >
            <Stack sx={{ gap: 1.25 }}>
                <Stack
                    direction='row'
                    sx={{ alignItems: 'baseline', justifyContent: 'space-between', gap: 1 }}
                >
                    <Box component='h1' sx={{ ...headingSx, fontSize: 34 }}>
                        Daily Mix
                    </Box>
                    <Box
                        sx={{
                            fontFamily: CONDENSED,
                            fontWeight: 600,
                            fontSize: 18,
                            letterSpacing: '0.03em',
                            textTransform: 'uppercase',
                            color: 'dojoOrange.main',
                        }}
                    >
                        {today ? formatDay(today, true) : `Starts ${formatDay(DAILY_MIX_START)}`}
                    </Box>
                </Stack>
                <Box component='ul' sx={{ m: 0, pl: 2.25 }}>
                    {INSTRUCTIONS.map((text) => (
                        <Typography
                            key={text}
                            component='li'
                            // Small enough for each line to fit on a narrow phone.
                            sx={{ fontSize: 'clamp(12px, 3.7vw, 15px)', lineHeight: 1.4 }}
                        >
                            {text}
                        </Typography>
                    ))}
                </Box>
                <Box
                    sx={{
                        display: 'grid',
                        gap: 1,
                        gridTemplateColumns: 'repeat(3, 1fr)',
                    }}
                >
                    {DAILY_MIX_LEVELS.map((level) => (
                        <LevelTile
                            key={level}
                            level={level}
                            record={today ? recordOf({ date: today, level }) : undefined}
                            href={today && setHref({ date: today, level })}
                        />
                    ))}
                </Box>
                {dates.length > 0 && <Leaderboard dates={dates} />}
            </Stack>

            {lifetime && lifetime.sets > 0 && (
                <Box>
                    <Box component='h2' sx={{ ...headingSx, mb: 1 }}>
                        Lifetime
                    </Box>
                    <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'repeat(2, 1fr)' }}>
                        {DAILY_MIX_KINDS.map((kind) => (
                            <Box key={kind} sx={{ ...boxSx, p: 2 }}>
                                <Typography sx={{ color: 'text.secondary' }}>
                                    {KIND_TEXT[kind]}
                                </Typography>
                                <Box sx={{ ...headingSx, fontSize: 36 }}>
                                    {formatPercent(lifetime[kind])}
                                </Box>
                                <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                                    {lifetime[kind].correct} of {lifetime[kind].total}
                                </Typography>
                            </Box>
                        ))}
                    </Box>
                </Box>
            )}

            {past.length > 0 && (
                <Box>
                    <Box component='h2' sx={{ ...headingSx, mb: 1 }}>
                        Past days
                    </Box>
                    <Stack sx={{ gap: 1 }}>
                        {past.slice(0, days).map((date) => (
                            <Box
                                key={date}
                                sx={{
                                    display: 'grid',
                                    alignItems: 'center',
                                    gap: 1,
                                    gridTemplateColumns: '3.5rem repeat(3, 1fr)',
                                }}
                            >
                                <Typography>{formatDay(date)}</Typography>
                                {DAILY_MIX_LEVELS.map((level) => (
                                    <PastSet
                                        key={level}
                                        set={{ date, level }}
                                        record={recordOf({ date, level })}
                                    />
                                ))}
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

/** A set of a past day: filled with its color and showing the score once it is finished. */
function PastSet({ set, record }: { set: GetDailyMixSetRequest; record?: DailyMixRecord }) {
    const { name } = LEVEL_TEXT[set.level];
    const done = isDone(record);
    const score = record && `${done ? record.correct : record.answered}/${DAILY_MIX_SIZE}`;
    return (
        <Button
            component={Link}
            href={setHref(set)}
            aria-label={[name, formatDay(set.date), score].filter(Boolean).join(' ')}
            sx={{
                height: 44,
                minWidth: 0,
                px: 0.5,
                borderRadius: '8px',
                textTransform: 'none',
                fontFamily: CONDENSED,
                fontWeight: 600,
                fontSize: 18,
                ...(done
                    ? glossSx(set.level, 3)
                    : {
                          color: 'text.primary',
                          boxShadow: `inset 0 0 0 2px ${LEVEL_COLOR[set.level].main}`,
                      }),
            }}
        >
            {done ? score : name}
        </Button>
    );
}
