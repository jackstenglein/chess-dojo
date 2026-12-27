import { useAuth } from '@/auth/Auth';
import {
    DAILY_MIX_KINDS,
    dailyMixPerformance,
    DailyMixResult,
    dailyMixScorecard,
    DailyMixSet,
    DailyMixSolution,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { ChevronLeft, ChevronRight, IosShare } from '@mui/icons-material';
import {
    Box,
    Button,
    IconButton,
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
import { afterMoves, MixBoard, squaresOf, toSan } from './MixBoard';
import { layoutSx } from './PlaySet';
import { ShareDialog } from './ShareDialog';

/** Stands for the visitor in the results. No member can have it as a username. */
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
    const rating = dailyMixPerformance(
        review.solutions.map((s) => s.rating),
        mine.correct,
    );
    const guest = user ? '' : getGuestName();
    // Visitors are not saved, but they see where they would stand.
    const me = { ...mine, rating, username: GUEST, displayName: guest, cohort: '' };
    const results = guest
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
                <Button
                    variant='contained'
                    startIcon={<IosShare />}
                    onClick={() => setSharing(true)}
                >
                    Share
                </Button>
                {!user && <JoinInvite name={guest} />}
                {sharing && (
                    <ShareDialog set={set} result={mine} onClose={() => setSharing(false)} />
                )}
            </Stack>

            <Box sx={layoutSx}>
                <PuzzleReview
                    key={index}
                    puzzle={set.puzzles[index]}
                    answer={set.answers[index]}
                    solution={review.solutions[index]}
                    marks={<Marks marks={marks} size={32} current={index} onSelect={setIndex} />}
                />
            </Box>

            <Results results={results} username={user?.username ?? GUEST} />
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

/** One puzzle with what was played, the best move and how it goes on. */
function PuzzleReview({
    puzzle,
    answer,
    solution,
    marks,
}: {
    puzzle: DailyMixSet['puzzles'][number];
    answer: DailyMixSet['answers'][number];
    solution: DailyMixSolution;
    marks: React.ReactNode;
}) {
    /** How many moves of the solution are on the board. */
    const [ply, setPly] = useState(0);
    const { moves } = solution;
    const orientation = puzzle.fen.split(' ')[1] === 'w' ? 'white' : 'black';
    const san = useMemo(() => toSan(puzzle.fen, moves), [puzzle.fen, moves]);
    const [answerSan] = useMemo(
        () => toSan(puzzle.fen, answer.move ? [answer.move] : []),
        [puzzle.fen, answer.move],
    );
    const fen = useMemo(
        () => (ply ? afterMoves(puzzle.fen, moves.slice(0, ply)) : puzzle.fen),
        [puzzle.fen, moves, ply],
    );
    const shapes = useMemo(() => {
        if (ply) return [];
        const arrow = (uci: string, brush: string) => {
            const [orig, dest] = squaresOf(uci);
            return { orig, dest, brush };
        };
        return [
            ...(answer.correct || !answer.move ? [] : [arrow(answer.move, 'red')]),
            arrow(answer.correct ? answer.move : moves[0], 'green'),
        ];
    }, [ply, answer, moves]);

    const [, turn, , , , number] = puzzle.fen.split(' ');
    const label = (i: number) => {
        const half = i + (turn === 'w' ? 0 : 1);
        const n = Number(number) + Math.floor(half / 2);
        return half % 2 === 0 ? `${n}. ` : i === 0 ? `${n}… ` : '';
    };

    return (
        <>
            <MixBoard
                fen={fen}
                last={ply ? moves[ply - 1] : puzzle.last}
                orientation={orientation}
                shapes={shapes}
            />
            <Stack sx={{ gap: 2 }}>
                {marks}
                <Box>
                    <Typography variant='h5' sx={{ fontWeight: 600 }}>
                        {KIND_TEXT[solution.kind]}
                    </Typography>
                    <Typography sx={{ color: 'text.secondary' }}>
                        {solution.theme} · {solution.rating}
                    </Typography>
                    {solution.game && (
                        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                            {solution.game}
                        </Typography>
                    )}
                </Box>
                {answerSan ? (
                    <Typography>
                        You played {label(0)}
                        <b>{answerSan}</b> in {formatTime(answer.ms)}
                    </Typography>
                ) : (
                    <Typography>Time ran out</Typography>
                )}
                <Stack direction='row' sx={{ flexWrap: 'wrap', columnGap: 0.5 }}>
                    {san.map((m, i) => (
                        <Box
                            key={i}
                            component='button'
                            type='button'
                            onClick={() => setPly(i + 1)}
                            aria-current={ply === i + 1 ? 'true' : undefined}
                            sx={{
                                border: 0,
                                borderRadius: 1,
                                px: 0.75,
                                py: 0.5,
                                font: 'inherit',
                                color: 'inherit',
                                cursor: 'pointer',
                                fontWeight: i === 0 ? 700 : 400,
                                bgcolor: ply === i + 1 ? 'action.selected' : 'transparent',
                                '&:hover': { bgcolor: 'action.hover' },
                            }}
                        >
                            {label(i)}
                            {m}
                        </Box>
                    ))}
                </Stack>
                <Stack direction='row'>
                    <IconButton
                        aria-label='Previous move'
                        disabled={ply === 0}
                        onClick={() => setPly(ply - 1)}
                    >
                        <ChevronLeft />
                    </IconButton>
                    <IconButton
                        aria-label='Next move'
                        disabled={ply === moves.length}
                        onClick={() => setPly(ply + 1)}
                    >
                        <ChevronRight />
                    </IconButton>
                </Stack>
            </Stack>
        </>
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
