import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import {
    DAILY_MIX_KINDS,
    DailyMixResult,
    dailyMixScorecard,
    DailyMixSet,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { ArrowBack, IosShare } from '@mui/icons-material';
import {
    Box,
    Button,
    Paper,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableRow,
    Typography,
} from '@mui/material';
import { useMemo, useState } from 'react';
import { Comments } from './Comments';
import { formatTime, KIND_TEXT } from './dailyMixText';
import { getGuestName } from './guestSets';
import { JoinInvite } from './JoinInvite';
import { Marks } from './Marks';
import { Member } from './Member';
import { layoutSx } from './PlaySet';
import { PuzzleReview } from './PuzzleReview';
import { ShareDialog } from './ShareDialog';

/** Stands for a visitor who is not listed. No member can have it as a username. */
const GUEST = '';

/** A finished set: the score, every puzzle with its solution, and how everyone did. */
export function ReviewSet({
    set,
    review,
}: {
    set: DailyMixSet;
    review: NonNullable<DailyMixSet['review']>;
}) {
    const { user } = useAuth();
    const [index, setIndex] = useState(0);
    const [sharing, setSharing] = useState(false);
    const mine = useMemo(() => dailyMixScorecard(set.answers, set.level), [set]);
    const { marks } = mine;
    const { rating } = review;
    const username = user?.username ?? review.visitor ?? GUEST;
    const place = review.results.findIndex((r) => r.username === username) + 1;
    const players = review.results.length;
    const guest = user ? '' : getGuestName();
    const name = user?.displayName || user?.username || guest;
    const cohort = user?.dojoCohort;
    const shared = useMemo(
        () => ({
            ...mine,
            rating,
            name,
            cohort,
            ...(place > 0 && { rank: { place, players } }),
        }),
        [mine, rating, name, cohort, place, players],
    );
    // A visitor who could not be listed still sees where they would stand.
    const me = {
        ...mine,
        rating,
        username: GUEST,
        displayName: guest,
        cohort: '',
        visitor: true,
    };
    const results =
        guest && !place
            ? [...review.results, me].sort((a, b) => b.rating - a.rating || a.ms - b.ms)
            : review.results;

    return (
        <Stack sx={{ gap: 5 }}>
            <Stack sx={{ alignItems: 'center', gap: 2 }}>
                <Stack direction='row' sx={{ gap: { xs: 2, sm: 6 }, textAlign: 'center' }}>
                    <Total label='Performance' value={String(rating)} />
                    <Total label='Correct' value={`${mine.correct}/${marks.length}`} />
                    <Total label='Time' value={formatTime(mine.ms)} />
                    {DAILY_MIX_KINDS.map((kind) => {
                        const list = marks.filter((_, i) => review.solutions[i].kind === kind);
                        const right = list.filter(Boolean).length;
                        return (
                            <Total
                                key={kind}
                                label={KIND_TEXT[kind]}
                                value={`${right}/${list.length}`}
                            />
                        );
                    })}
                </Stack>
                <Stack direction='row' sx={{ gap: 1.5 }}>
                    <Button
                        component={Link}
                        href={`/daily?date=${set.date}`}
                        variant='outlined'
                        startIcon={<ArrowBack />}
                    >
                        Daily Mix
                    </Button>
                    <Button
                        variant='contained'
                        startIcon={<IosShare />}
                        onClick={() => setSharing(true)}
                    >
                        Share
                    </Button>
                </Stack>
                {!user && <JoinInvite name={guest} date={set.date} />}
                {sharing && (
                    <ShareDialog set={set} result={shared} onClose={() => setSharing(false)} />
                )}
            </Stack>

            <Box sx={layoutSx}>
                <Box sx={{ gridColumn: '1 / -1' }}>
                    <Marks marks={marks} size={32} current={index} onSelect={setIndex} />
                </Box>
                <PuzzleReview
                    key={index}
                    puzzle={set.puzzles[index]}
                    answer={set.answers[index]}
                    solution={review.solutions[index]}
                />
            </Box>

            <Results results={results} username={username} />
            <Comments set={set} />
        </Stack>
    );
}

function Total({ label, value }: { label: string; value: string }) {
    return (
        <Box>
            <Typography
                sx={{
                    fontSize: { xs: '1.3rem', sm: '2.2rem' },
                    fontWeight: 700,
                    lineHeight: 1.2,
                    fontVariantNumeric: 'tabular-nums',
                }}
            >
                {value}
            </Typography>
            <Typography
                sx={{ color: 'text.secondary', fontSize: { xs: '0.75rem', sm: '0.875rem' } }}
            >
                {label}
            </Typography>
        </Box>
    );
}

/** Everyone who finished the set, best first. */
function Results({ results, username }: { results: DailyMixResult[]; username?: string }) {
    return (
        <Stack sx={{ gap: 1.5 }}>
            <Typography variant='h5'>Results</Typography>
            {results.length === 0 && <Typography color='text.secondary'>No results yet</Typography>}
            <TableContainer component={Paper} variant='outlined' hidden={!results.length}>
                <Table size='small' aria-label='Results' sx={{ '& td': { px: { xs: 1, sm: 2 } } }}>
                    <TableBody>
                        {results.map((r, i) => (
                            <TableRow key={r.username} selected={r.username === username}>
                                <TableCell sx={{ width: 40, color: 'text.secondary' }}>
                                    {i + 1}
                                </TableCell>
                                <TableCell>
                                    <Member member={r} />
                                </TableCell>
                                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>
                                    <Marks marks={r.marks} size={18} />
                                </TableCell>
                                <TableCell align='right' sx={{ fontWeight: 700 }}>
                                    {r.rating}
                                </TableCell>
                                <TableCell align='right'>
                                    {r.correct}/{r.marks.length}
                                </TableCell>
                                <TableCell
                                    align='right'
                                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                                >
                                    {formatTime(r.ms)}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
        </Stack>
    );
}
