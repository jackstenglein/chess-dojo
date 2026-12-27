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
import { Member } from './Member';

/** How many members are listed at first. */
const LEADERS_SHOWN = 10;

const ROW_HEIGHT = 46;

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
                <Typography variant='h6' component='h2' sx={{ flexGrow: 1, fontWeight: 700 }}>
                    Leaderboard
                </Typography>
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
            <DayLeaders key={dates[day]} date={dates[day]} />
        </Box>
    );
}

function DayLeaders({ date }: { date: string }) {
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

    const leaders = request.data?.leaders;
    if (!leaders?.length) {
        return (
            <Box
                sx={{
                    ...boxSx,
                    minHeight: 3 * ROW_HEIGHT,
                    display: 'grid',
                    placeItems: 'center',
                }}
            >
                {leaders && <Typography color='text.secondary'>No scores yet</Typography>}
                {!leaders && !request.isFailure() && <CircularProgress size={24} />}
                <RequestSnackbar request={request} />
            </Box>
        );
    }

    const ranked = leaders.map((leader, i) => ({ ...leader, rank: i + 1 }));
    const shown = all ? ranked : ranked.slice(0, LEADERS_SHOWN);
    // Members further down still see where they stand.
    const mine = all ? undefined : ranked.slice(LEADERS_SHOWN).find(isUser(user?.username));
    return (
        <>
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
                            bgcolor: isUser(user?.username)(leader) ? 'action.selected' : undefined,
                            '&:not(:first-of-type)': { borderTop: 1, borderColor: 'divider' },
                        }}
                    >
                        <Typography
                            sx={{
                                minWidth: 24,
                                textAlign: 'center',
                                fontWeight: 700,
                                color: leader.rank > 3 ? 'text.secondary' : undefined,
                            }}
                        >
                            {leader.rank}
                        </Typography>
                        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                            <Member
                                member={leader}
                                detail={`${leader.correct}/${leader.total} · ${formatTime(leader.ms)}`}
                            />
                        </Box>
                        <Typography sx={{ fontSize: '1.125rem', fontWeight: 800 }}>
                            {leader.points}
                        </Typography>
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
