import { getDailyMixLeaderboard } from '@/api/dojoDrillsApi';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import {
    DailyMixLeader,
    DailyMixLeaderboard,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { ChevronLeft, ChevronRight } from '@mui/icons-material';
import { Box, Button, CircularProgress, IconButton, Stack, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { formatDay, formatTime } from './dailyMixText';
import { dayStats } from './dayStats';
import { CONDENSED, headingSx } from './LevelTile';
import { Member } from './Member';
import { StatsStrip } from './StatsStrip';

/** How often today's scores are loaded again. */
const REFRESH_MS = 60_000;

/** How many members are listed at first. */
const LEADERS_SHOWN = 10;

const ROW_HEIGHT = 46;

const numberSx = { fontFamily: CONDENSED, fontWeight: 600 } as const;

/** Gold, silver and bronze for the first three. */
const MEDALS = [
    'linear-gradient(160deg, #ffe08a, #e0a21b)',
    'linear-gradient(160deg, #f4f6f8, #a3abb5)',
    'linear-gradient(160deg, #eeb383, #b06a35)',
];

/** A box on the front page. */
export const boxSx = {
    borderRadius: '12px',
    overflow: 'hidden',
    bgcolor: 'background.paper',
    border: 1,
    borderColor: 'divider',
} as const;

/**
 * The best scores of a day, over all its sets.
 * @param dates The days to choose from, newest first.
 */
export function Leaderboard({ dates }: { dates: string[] }) {
    const [day, setDay] = useState(0);
    return (
        <Box>
            <Stack direction='row' sx={{ alignItems: 'center', minHeight: 40, mb: 0.5 }}>
                <Box component='h2' sx={{ ...headingSx, flexGrow: 1 }}>
                    Leaderboard
                </Box>
                {dates.length > 1 && (
                    <>
                        <IconButton
                            aria-label='Day before'
                            disabled={day === dates.length - 1}
                            onClick={() => setDay(day + 1)}
                        >
                            <ChevronLeft />
                        </IconButton>
                        <Typography sx={{ minWidth: '3.5rem', textAlign: 'center' }}>
                            {formatDay(dates[day])}
                        </Typography>
                        <IconButton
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
            <DayLeaders key={dates[day]} date={dates[day]} live={day === 0} />
        </Box>
    );
}

/** @param live Whether the day is still going on, so that its scores keep coming in. */
function DayLeaders({ date, live }: { date: string; live: boolean }) {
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

    const leaders = request.data?.leaders;
    if (!leaders?.length) {
        const loading = !leaders && !request.isFailure();
        return (
            <>
                {loading && <StatsStrip />}
                <Box
                    sx={{
                        ...boxSx,
                        minHeight: 3 * ROW_HEIGHT,
                        display: 'grid',
                        placeItems: 'center',
                    }}
                >
                    {leaders && <Typography color='text.secondary'>No scores yet</Typography>}
                    {loading && <CircularProgress size={24} />}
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
            <StatsStrip stats={dayStats(leaders)} />
            <Box component='ol' aria-label='Leaderboard' sx={{ ...boxSx, m: 0, p: 0 }}>
                {[...shown, ...(mine ? [mine] : [])].map((leader) => (
                    <Stack
                        key={leader.username}
                        component='li'
                        direction='row'
                        sx={{
                            alignItems: 'center',
                            minHeight: ROW_HEIGHT,
                            pl: 1,
                            pr: 2,
                            gap: 1,
                            fontVariantNumeric: 'tabular-nums',
                            ...(isUser(user?.username)(leader) && {
                                bgcolor: 'action.selected',
                                boxShadow: 'inset 4px 0 0 var(--mui-palette-dojoOrange-main)',
                            }),
                            '&:not(:first-of-type)': { borderTop: 1, borderColor: 'divider' },
                        }}
                    >
                        <Box
                            sx={{
                                ...numberSx,
                                flexShrink: 0,
                                width: 26,
                                height: 26,
                                display: 'grid',
                                placeItems: 'center',
                                borderRadius: '50%',
                                fontSize: 17,
                                ...(MEDALS[leader.rank - 1]
                                    ? { color: '#1b1404', background: MEDALS[leader.rank - 1] }
                                    : { color: 'text.secondary' }),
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
                        <Box sx={{ ...numberSx, fontSize: 23 }}>{leader.points}</Box>
                    </Stack>
                ))}
            </Box>
            {!all && leaders.length > LEADERS_SHOWN && (
                <Button sx={{ mt: 1 }} onClick={() => setAll(true)}>
                    Show all
                </Button>
            )}
        </>
    );
}

const isUser = (username?: string) => (leader: DailyMixLeader) => leader.username === username;
