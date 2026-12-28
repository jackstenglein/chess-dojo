'use client';

import { useApi } from '@/api/Api';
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
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { ArrowBack } from '@mui/icons-material';
import {
    Box,
    Button,
    Container,
    GlobalStyles,
    IconButton,
    Stack,
    Theme,
    Typography,
} from '@mui/material';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { formatDay, formatPercent, KIND_TEXT, LEVEL_TEXT } from './dailyMixText';
import { DayPicker } from './DayPicker';
import {
    getGuestAnswers,
    getGuestRecords,
    guestStreakDays,
    hasGuestSets,
    keepGuestSets,
    setGuestAnswers,
} from './guestSets';
import { InfoDialog } from './InfoDialog';
import { Leaderboard } from './Leaderboard';
import { isDone, LevelTile } from './LevelTile';
import { MixSettings } from './MixSettings';
import { BOOK, GOLD, headingSx, numberSx, paintSx, PIGMENT, ruleSx } from './oldWorld';
import { PlaySet } from './PlaySet';
import { ReadyForm } from './ReadyForm';
import { ReviewSet } from './ReviewSet';
import { Streak } from './Streak';
import { useToday } from './useToday';

/** How many past days are listed at first, and how many more each time. */
const DAYS_SHOWN = 14;

/** How a set works. */
const INSTRUCTIONS = [
    '1 move per puzzle',
    `${DAILY_MIX_SIZE} puzzles per set, a mix of tactical and positional`,
    `${DAILY_MIX_LIMIT_MS / 60_000} minutes + ${DAILY_MIX_INCREMENT_MS / 1000} seconds per puzzle`,
];

/** A touch lighter than the other pages in the dark. The light theme stays as it is. */
const pageStyles = (theme: Theme) => ({
    body: theme.applyStyles('dark', { backgroundColor: '#23211f' }),
});

const setHref = ({ date, level }: GetDailyMixSetRequest) => `/daily?date=${date}&level=${level}`;

/**
 * Daily Mix: three sets of 8 puzzles every day, half tactical and half positional. Which is
 * which is only shown once a set is finished. Everyone can play, but only members' answers are
 * saved and count for the leaderboard. ?date=2026-12-27&level=easy opens a set.
 */
export function DailyMixPage() {
    const { status } = useAuth();
    const params = useSearchParams();
    const today = useToday();
    const keeping = useKeepGuestSets();
    if (status === AuthStatus.Loading || keeping) return <LoadingPage />;

    const set = getDailyMixSetSchema.safeParse(Object.fromEntries(params));
    return (
        <Container maxWidth='lg' sx={{ py: { xs: 2, md: 4 } }}>
            <GlobalStyles styles={pageStyles} />
            {set.success ? (
                <SetView key={`${set.data.date}-${set.data.level}`} {...set.data} />
            ) : (
                // A new day starts the page over, with the new sets.
                <Home key={today} today={today} />
            )}
        </Container>
    );
}

/**
 * Saves what the player did before they signed in to their account.
 * @returns Whether it is still being saved.
 */
function useKeepGuestSets(): boolean {
    const { status, updateUser } = useAuth();
    const { getUser } = useApi();
    const signedIn = status === AuthStatus.Authenticated;
    const [keeping, setKeeping] = useState(hasGuestSets);

    useEffect(() => {
        if (!signedIn || !keeping) return;
        keepGuestSets()
            .then(getUser)
            // The sets are now on the member's training plan.
            .then(({ data: { customTasks, progress } }) => updateUser({ customTasks, progress }))
            .catch(() => undefined)
            .finally(() => setKeeping(false));
    }, [signedIn, keeping, getUser, updateUser]);

    return signedIn && keeping;
}

/** Loads a set, and shows it to play or, once it is finished, to review. */
function SetView({ date, level }: GetDailyMixSetRequest) {
    const { status, updateUser } = useAuth();
    const { getUser } = useApi();
    const signedIn = status === AuthStatus.Authenticated;
    const request = useRequest();
    const { onStart, onSuccess, onFailure } = request;
    const [set, setSet] = useState<DailyMixSet>();
    const [ready, setReady] = useState(false);
    const started = signedIn || ready || !!set?.answers.length;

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
            if (signedIn && next.review) {
                // The set is now on the member's training plan. If this fails, a reload shows it.
                getUser()
                    .then(({ data: { customTasks, progress } }) =>
                        updateUser({ customTasks, progress }),
                    )
                    .catch(() => undefined);
            }
        },
        [signedIn, getUser, updateUser],
    );

    const title = (
        <Typography variant='h6' component='h1'>
            {LEVEL_TEXT[level].name} · {formatDay(date)}
        </Typography>
    );
    return (
        <Stack sx={{ gap: { xs: 1.5, md: 3 } }}>
            <Stack direction='row' sx={{ alignItems: 'center', gap: 1 }}>
                <IconButton
                    component={Link}
                    href={`/daily?date=${date}`}
                    aria-label='Back to Daily Mix'
                >
                    <ArrowBack />
                </IconButton>
                {set && !set.review ? <MixSettings>{title}</MixSettings> : title}
            </Stack>
            {!set && !request.isFailure() && <LoadingPage />}
            {set &&
                (set.review ? (
                    <ReviewSet set={set} review={set.review} />
                ) : started ? (
                    <PlaySet set={set} onAnswer={onAnswer} />
                ) : (
                    <ReadyForm level={level} onReady={() => setReady(true)} />
                ))}
            <RequestSnackbar request={request} />
        </Stack>
    );
}

/**
 * The sets and leaderboard of a day, today unless ?date=2026-12-27 says otherwise, and lifetime
 * scores and past days.
 */
function Home({ today }: { today: string }) {
    const signedIn = useAuth().status === AuthStatus.Authenticated;
    const request = useRequest<DailyMixHistory>();
    const { onStart, onSuccess, onFailure } = request;
    const [days, setDays] = useState(DAYS_SHOWN);
    /** Today is missing until the first day has begun. */
    const [dates] = useState(() => dailyMixDates(today));
    const from = useSearchParams().get('date');
    const [day, setDay] = useState(() => Math.max(0, dates.indexOf(from ?? '')));
    const shown = dates.at(day);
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
    /** Not there if they could not be loaded. */
    const streakDays = signedIn ? request.data?.streakDays : guestStreakDays(guestSets, today);
    const recordOf = (set: GetDailyMixSetRequest) =>
        sets?.find((s) => s.date === set.date && s.level === set.level);

    return (
        <Stack
            sx={{
                gap: 4,
                maxWidth: 640,
                mx: 'auto',
                fontFamily: BOOK,
                fontWeight: 500,
                fontVariantNumeric: 'lining-nums',
                '& .MuiTypography-root': { fontFamily: BOOK, fontWeight: 500 },
            }}
        >
            <Stack sx={{ gap: 1.25 }}>
                <Stack
                    direction='row'
                    sx={{
                        ...ruleSx,
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1,
                        pb: 0.5,
                    }}
                >
                    <Stack direction='row' sx={{ gap: 0.25 }}>
                        <Box
                            component='h1'
                            sx={{
                                ...headingSx,
                                fontSize: 'clamp(27px, 8.4vw, 36px)',
                                lineHeight: 1.1,
                                whiteSpace: 'nowrap',
                            }}
                        >
                            Daily Mix
                        </Box>
                        <InfoDialog />
                    </Stack>
                    {shown ? (
                        <DayPicker weekday dates={dates} day={day} onDay={setDay} />
                    ) : (
                        <Box sx={{ fontSize: 18, fontStyle: 'italic', whiteSpace: 'nowrap' }}>
                            Starts {formatDay(DAILY_MIX_START)}
                        </Box>
                    )}
                </Stack>
                <Box
                    component='ul'
                    sx={{
                        m: 0,
                        pl: 2.25,
                        listStyleType: "'◆  '",
                        '& ::marker': { fontSize: 9, color: GOLD },
                    }}
                >
                    {INSTRUCTIONS.map((text) => (
                        <Typography
                            key={text}
                            component='li'
                            // Small enough for each line to fit on a narrow phone.
                            sx={{ fontSize: 'clamp(13px, 4.15vw, 18px)', lineHeight: 1.25 }}
                        >
                            {text}
                        </Typography>
                    ))}
                </Box>
                {dates.length > 0 && streakDays && (
                    <Streak days={streakDays} today={today} guest={!signedIn} />
                )}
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
                            record={shown ? recordOf({ date: shown, level }) : undefined}
                            href={shown && setHref({ date: shown, level })}
                        />
                    ))}
                </Box>
                {dates.length > 0 && <Leaderboard dates={dates} day={day} onDay={setDay} />}
            </Stack>

            {lifetime && lifetime.sets > 0 && (
                <Box>
                    <Box component='h2' sx={{ ...headingSx, ...ruleSx, pb: 0.5, mb: 1 }}>
                        Lifetime
                    </Box>
                    <Stack direction='row' sx={{ gap: 4 }}>
                        {DAILY_MIX_KINDS.map((kind) => (
                            <Box key={kind}>
                                <Box sx={{ ...numberSx, fontSize: 38, lineHeight: 1.1 }}>
                                    {formatPercent(lifetime[kind])}
                                </Box>
                                <Typography sx={{ fontSize: 18 }}>
                                    {KIND_TEXT[kind]}, {lifetime[kind].correct} of{' '}
                                    {lifetime[kind].total}
                                </Typography>
                            </Box>
                        ))}
                    </Stack>
                </Box>
            )}

            {past.length > 0 && (
                <Box>
                    <Box component='h2' sx={{ ...headingSx, ...ruleSx, pb: 0.5, mb: 1 }}>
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
                                <Typography sx={{ fontSize: 18 }}>{formatDay(date)}</Typography>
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
                        <Button
                            sx={{
                                mt: 1,
                                fontFamily: BOOK,
                                fontSize: 17,
                                textTransform: 'none',
                                color: 'inherit',
                                textDecoration: 'underline',
                            }}
                            onClick={() => setDays(days + DAYS_SHOWN)}
                        >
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
    const score = done && `${record?.correct}/${DAILY_MIX_SIZE}`;
    return (
        <Button
            component={Link}
            href={setHref(set)}
            aria-label={[name, formatDay(set.date), score].filter(Boolean).join(' ')}
            sx={{
                height: 44,
                minWidth: 0,
                px: 0.5,
                fontFamily: BOOK,
                fontWeight: done ? 700 : 500,
                fontVariantNumeric: 'lining-nums',
                fontSize: 18,
                textTransform: 'none',
                ...(done ? paintSx(set.level) : { color: 'text.primary', borderRadius: '2px' }),
                border: `2px solid ${PIGMENT[set.level]}`,
            }}
        >
            {score || name}
        </Button>
    );
}
