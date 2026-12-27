import { getDailyMixLeaderboard } from '@/api/dojoDrillsApi';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import {
    DAILY_MIX_LEVELS,
    DailyMixLeader,
    DailyMixLeaderboard,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { ChevronLeft, ChevronRight } from '@mui/icons-material';
import {
    Box,
    Button,
    ButtonBase,
    CircularProgress,
    IconButton,
    Stack,
    Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';
import { formatDay, formatTime, LEVEL_TEXT } from './dailyMixText';
import { dayStats } from './dayStats';
import { DayTally } from './DayTally';
import { Member } from './Member';
import { FELL, headingSx, RUBRIC, vellumSx } from './oldWorld';

/** The leaderboards of a day. */
const BOARDS = ['overall', ...DAILY_MIX_LEVELS] as const;
type Board = (typeof BOARDS)[number];

/** How often today's scores are loaded again. */
const REFRESH_MS = 60_000;

/** How many members are listed at first. */
const LEADERS_SHOWN = 10;

/**
 * The best performances of a day.
 * @param dates The days to choose from, newest first.
 */
export function Leaderboard({ dates }: { dates: string[] }) {
    const [day, setDay] = useState(0);
    const [board, setBoard] = useState<Board>('overall');
    return (
        <Box
            sx={{
                ...vellumSx,
                px: 2,
                pt: 1,
                pb: 1.5,
                fontFamily: FELL,
                '& .MuiTypography-root, & .MuiButton-root': { fontFamily: FELL },
                '& .MuiTypography-body1': { fontSize: 18 },
                '& .MuiTypography-caption': { fontSize: 14.5 },
                '& .MuiIconButton-root, & .MuiButton-root': { color: 'inherit' },
                '& .MuiIconButton-root.Mui-disabled': { color: 'inherit', opacity: 0.3 },
            }}
        >
            <Stack direction='row' sx={{ alignItems: 'center', minHeight: 40 }}>
                <Box component='h2' sx={{ ...headingSx, flexGrow: 1 }}>
                    Leaderboard
                </Box>
                {dates.length > 1 && (
                    <>
                        <IconButton
                            size='small'
                            aria-label='Day before'
                            disabled={day === dates.length - 1}
                            onClick={() => setDay(day + 1)}
                        >
                            <ChevronLeft />
                        </IconButton>
                        <Typography sx={{ minWidth: '3.25rem', textAlign: 'center' }}>
                            {formatDay(dates[day])}
                        </Typography>
                        <IconButton
                            size='small'
                            aria-label='Day after'
                            edge='end'
                            disabled={day === 0}
                            onClick={() => setDay(day - 1)}
                        >
                            <ChevronRight />
                        </IconButton>
                    </>
                )}
            </Stack>
            <Stack direction='row' sx={{ gap: { xs: 2, sm: 2.5 }, mb: 0.5 }}>
                {BOARDS.map((b) => (
                    <ButtonBase
                        key={b}
                        aria-pressed={b === board}
                        onClick={() => setBoard(b)}
                        sx={{
                            minHeight: 32,
                            fontFamily: FELL,
                            fontSize: 19,
                            borderBottom: '2px solid transparent',
                            ...(b === board && { color: RUBRIC, borderBottomColor: RUBRIC }),
                        }}
                    >
                        {b === 'overall' ? 'Overall' : LEVEL_TEXT[b].name}
                    </ButtonBase>
                ))}
            </Stack>
            <DayLeaders key={dates[day]} date={dates[day]} live={day === 0} board={board} />
        </Box>
    );
}

/**
 * The best of a day: over all three sets, or on one of them.
 * @param live Whether the day is still going on, so that its scores keep coming in.
 */
function DayLeaders({ date, live, board }: { date: string; live: boolean; board: Board }) {
    const { user } = useAuth();
    const request = useRequest<DailyMixLeaderboard>();
    const { onStart, onSuccess, onFailure } = request;
    const [all, setAll] = useState(false);

    useEffect(() => {
        onStart();
        getDailyMixLeaderboard({ date })
            .then(({ data }) => onSuccess(data))
            .catch(onFailure);
    }, [date, onStart, onSuccess, onFailure]);

    useEffect(() => {
        if (!live) return;
        const timer = setInterval(() => {
            if (document.hidden) return;
            getDailyMixLeaderboard({ date })
                .then(({ data }) => onSuccess(data))
                // The scores from before stay, and the next try is a minute away.
                .catch(() => undefined);
        }, REFRESH_MS);
        return () => clearInterval(timer);
    }, [date, live, onSuccess]);

    const { data } = request;
    const leaders = board === 'overall' ? data?.leaders : data?.sets[board];
    const finished = data && (board === 'overall' ? Object.values(data.sets).flat() : leaders);
    const tally = !!finished?.length && <DayTally key={board} stats={dayStats(finished)} />;
    if (!leaders?.length) {
        return (
            <>
                {tally}
                <Box sx={{ minHeight: 150, display: 'grid', placeItems: 'center' }}>
                    {leaders && (
                        <Typography sx={{ fontStyle: 'italic' }}>
                            {tally ? 'No one has finished all three yet' : 'No scores yet'}
                        </Typography>
                    )}
                    {!leaders && !request.isFailure() && (
                        <CircularProgress size={24} color='inherit' />
                    )}
                    <RequestSnackbar request={request} />
                </Box>
            </>
        );
    }

    const ranked = leaders.map((leader, i) => ({ ...leader, rank: i + 1 }));
    const shown = all ? ranked : ranked.slice(0, LEADERS_SHOWN);
    // Members further down still see where they stand.
    const mine = all ? undefined : ranked.slice(LEADERS_SHOWN).find(isUser(user?.username));
    return (
        <>
            {tally}
            <Box
                component='ol'
                aria-label='Leaderboard'
                sx={{ m: 0, mt: 1, p: 0, borderTop: '4px double', listStyle: 'none' }}
            >
                {[...shown, ...(mine ? [mine] : [])].map((leader) => {
                    const me = isUser(user?.username)(leader);
                    return (
                        <Stack
                            key={leader.username}
                            component='li'
                            direction='row'
                            sx={{
                                position: 'relative',
                                alignItems: 'center',
                                minHeight: 45,
                                gap: 1,
                                '&:not(:first-of-type)': {
                                    borderTop: '1px solid rgba(42, 28, 16, 0.3)',
                                },
                                ...(me && {
                                    bgcolor: 'rgba(150, 39, 26, 0.12)',
                                    // A hand in the margin, as readers once marked their books.
                                    '&::before': {
                                        content: "'☞\\fe0e'",
                                        position: 'absolute',
                                        left: -16,
                                        fontSize: 17,
                                        color: RUBRIC,
                                    },
                                }),
                            }}
                        >
                            <Box
                                sx={{
                                    ...headingSx,
                                    flexShrink: 0,
                                    minWidth: 24,
                                    textAlign: 'center',
                                    fontSize: leader.rank > 3 ? 20 : 26,
                                    color: leader.rank > 3 ? undefined : RUBRIC,
                                }}
                            >
                                {leader.rank}
                            </Box>
                            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                                <Member
                                    member={leader}
                                    detail={`${leader.correct}/${leader.total} · ${formatTime(leader.ms)}`}
                                />
                            </Box>
                            <Box
                                sx={{
                                    ...headingSx,
                                    minWidth: 42,
                                    fontSize: 24,
                                    textAlign: 'right',
                                }}
                            >
                                {leader.rating}
                            </Box>
                        </Stack>
                    );
                })}
            </Box>
            {!all && leaders.length > LEADERS_SHOWN && (
                <Button
                    sx={{ mt: 1, fontSize: 17, textTransform: 'none', textDecoration: 'underline' }}
                    onClick={() => setAll(true)}
                >
                    Show all
                </Button>
            )}
        </>
    );
}

const isUser = (username?: string) => (leader: DailyMixLeader) => leader.username === username;
