import { getDailyMixLeaderboard } from '@/api/dojoDrillsApi';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import Avatar from '@/profile/Avatar';
import CohortIcon from '@/scoreboard/CohortIcon';
import {
    DAILY_MIX_LEVELS,
    DailyMixLeader,
    DailyMixLeaderboard,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { Box, Button, ButtonBase, CircularProgress, Stack, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { finishedDay, formatDay, formatShortDay, formatTime, LEVEL_TEXT } from './dailyMixText';
import { DayPicker } from './DayPicker';
import { dayStats } from './dayStats';
import { DayTally } from './DayTally';
import { BOOK, headingSx, numberSx, RUBRIC, vellumSx } from './oldWorld';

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
 * @param day The index of the day shown. It is the one the whole page shows.
 */
export function Leaderboard({
    dates,
    day,
    onDay,
}: {
    dates: string[];
    day: number;
    onDay: (day: number) => void;
}) {
    const [board, setBoard] = useState<Board>('overall');
    return (
        <Box
            sx={{
                ...vellumSx,
                px: { xs: 1.25, sm: 2 },
                pt: 1,
                pb: 1.5,
                fontFamily: BOOK,
                fontWeight: 500,
                fontVariantNumeric: 'lining-nums',
                '& .MuiTypography-root, & .MuiButton-root': { fontFamily: BOOK, fontWeight: 500 },
                '& .MuiTypography-body1': { fontSize: 18 },
                '& .MuiTypography-caption': { fontSize: 14.5 },
                '& .MuiButton-root': { color: 'inherit' },
            }}
        >
            <Stack direction='row' sx={{ alignItems: 'center', minHeight: 40 }}>
                <Box
                    component='h2'
                    sx={{ ...headingSx, flexGrow: 1, fontSize: 'clamp(19px, 5.9vw, 23px)' }}
                >
                    Leaderboard
                </Box>
                {dates.length > 1 && <DayPicker dates={dates} day={day} onDay={onDay} />}
            </Stack>
            <Stack direction='row' sx={{ gap: { xs: 2, sm: 2.5 }, mb: 0.5 }}>
                {BOARDS.map((b) => (
                    <ButtonBase
                        key={b}
                        aria-pressed={b === board}
                        onClick={() => setBoard(b)}
                        sx={{
                            minHeight: 32,
                            fontFamily: BOOK,
                            fontSize: 18,
                            fontWeight: 500,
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
                                alignItems: 'center',
                                minHeight: 38,
                                gap: { xs: 0.625, sm: 1.25 },
                                '&:not(:first-of-type)': {
                                    borderTop: '1px solid rgba(42, 28, 16, 0.3)',
                                },
                                ...(me && {
                                    bgcolor: 'rgba(150, 39, 26, 0.12)',
                                }),
                            }}
                        >
                            <Box
                                sx={{
                                    ...numberSx,
                                    flexShrink: 0,
                                    minWidth: 20,
                                    textAlign: 'center',
                                    fontSize: 20,
                                    color: leader.rank > 3 ? undefined : RUBRIC,
                                }}
                            >
                                {leader.rank}
                            </Box>
                            {/* On a phone the room goes to the name. */}
                            <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
                                <Avatar
                                    username={leader.username}
                                    displayName={leader.displayName}
                                    size={26}
                                />
                            </Box>
                            <Typography
                                noWrap
                                sx={{ lineHeight: 1.3, '&&': { fontSize: { xs: 17, sm: 18 } } }}
                            >
                                {/* Profiles are for members, so visitors get no link. */}
                                {user ? (
                                    <Link
                                        href={`/profile/${leader.username}`}
                                        color='inherit'
                                        underline='hover'
                                    >
                                        {leader.displayName}
                                    </Link>
                                ) : (
                                    leader.displayName
                                )}
                            </Typography>
                            <Box sx={{ flexGrow: 1 }} />
                            <Box sx={{ display: 'flex', flexShrink: 0, width: 20 }}>
                                <CohortIcon cohort={leader.cohort} size={20} />
                            </Box>
                            <Box sx={{ ...detailSx, minWidth: '2.6em' }}>
                                {leader.correct}/{leader.total}
                            </Box>
                            <Box sx={{ ...detailSx, minWidth: '2.6em' }}>
                                {formatTime(leader.ms)}
                            </Box>
                            {leader.finished && <Solved day={finishedDay(leader.finished)} />}
                            <Box
                                sx={{
                                    ...numberSx,
                                    flexShrink: 0,
                                    minWidth: 44,
                                    fontSize: 20,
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

/** The day a result was finished. On a phone the room goes to the name. */
function Solved({ day }: { day: string }) {
    return (
        <Box
            title={`Solved ${formatDay(day)}`}
            sx={{ ...detailSx, minWidth: { xs: '2.3em', sm: '2.9em' }, whiteSpace: 'nowrap' }}
        >
            <Box component='span' sx={{ display: { sm: 'none' } }}>
                {formatShortDay(day)}
            </Box>
            <Box component='span' sx={{ display: { xs: 'none', sm: 'inline' } }}>
                {formatDay(day)}
            </Box>
        </Box>
    );
}

/** The score, the time and the day in a row. */
const detailSx = {
    flexShrink: 0,
    textAlign: 'right',
    fontSize: { xs: 14.5, sm: 16 },
    fontVariantNumeric: 'lining-nums tabular-nums',
} as const;

const isUser = (username?: string) => (leader: DailyMixLeader) => leader.username === username;
