import { getDailyMixLeaderboard } from '@/api/dojoDrillsApi';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import {
    DailyMixLeader,
    DailyMixLeaderboard,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { ChevronLeft, ChevronRight } from '@mui/icons-material';
import {
    Box,
    Button,
    CircularProgress,
    IconButton,
    Paper,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';
import { formatDay, formatTime } from './dailyMixText';
import { Member } from './Member';

/** How many members are listed at first. */
const LEADERS_SHOWN = 10;

/**
 * The best scores of a day, over all its sets.
 * @param dates The days to choose from, newest first.
 */
export function Leaderboard({ dates }: { dates: string[] }) {
    const [day, setDay] = useState(0);
    return (
        <Box>
            <Stack direction='row' sx={{ alignItems: 'center', mb: 1.5 }}>
                <Typography variant='h5' sx={{ flexGrow: 1 }}>
                    Leaderboard
                </Typography>
                <IconButton
                    aria-label='Day before'
                    disabled={day === dates.length - 1}
                    onClick={() => setDay(day + 1)}
                >
                    <ChevronLeft />
                </IconButton>
                <Typography sx={{ minWidth: '4rem', textAlign: 'center' }}>
                    {formatDay(dates[day])}
                </Typography>
                <IconButton
                    aria-label='Day after'
                    disabled={day === 0}
                    onClick={() => setDay(day - 1)}
                >
                    <ChevronRight />
                </IconButton>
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
            <Paper variant='outlined' sx={{ p: 3, textAlign: 'center' }}>
                {leaders && <Typography color='text.secondary'>No scores yet</Typography>}
                {!leaders && !request.isFailure() && <CircularProgress size={24} />}
                <RequestSnackbar request={request} />
            </Paper>
        );
    }

    const ranked = leaders.map((leader, i) => ({ ...leader, rank: i + 1 }));
    const shown = all ? ranked : ranked.slice(0, LEADERS_SHOWN);
    // Members further down still see where they stand.
    const mine = all ? undefined : ranked.slice(LEADERS_SHOWN).find(isUser(user?.username));
    return (
        <>
            <TableContainer component={Paper} variant='outlined'>
                <Table
                    size='small'
                    aria-label='Leaderboard'
                    sx={{ '& th, & td': { px: { xs: 1, sm: 2 } } }}
                >
                    <TableHead>
                        <TableRow>
                            <TableCell sx={{ width: 40 }} />
                            <TableCell />
                            <TableCell align='right'>Score</TableCell>
                            <TableCell align='right'>Correct</TableCell>
                            <TableCell align='right'>Time</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {[...shown, ...(mine ? [mine] : [])].map((leader) => (
                            <TableRow
                                key={leader.username}
                                selected={isUser(user?.username)(leader)}
                                sx={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                                <TableCell sx={{ color: 'text.secondary' }}>
                                    {leader.rank}
                                </TableCell>
                                <TableCell>
                                    <Member member={leader} />
                                </TableCell>
                                <TableCell align='right' sx={{ fontWeight: 700 }}>
                                    {leader.points}
                                </TableCell>
                                <TableCell align='right'>
                                    {leader.correct}/{leader.total}
                                </TableCell>
                                <TableCell align='right'>{formatTime(leader.ms)}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
            {!all && leaders.length > LEADERS_SHOWN && (
                <Button sx={{ mt: 1 }} onClick={() => setAll(true)}>
                    Show all
                </Button>
            )}
        </>
    );
}

const isUser = (username?: string) => (leader: DailyMixLeader) => leader.username === username;
