import { Box, Button, CircularProgress, LinearProgress, Stack, Typography } from '@mui/material';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Condensed, MUTED, ORANGE } from '../../class/sections/shared';
import { bodyFontSx, DANGER, SUCCESS } from '../../rush/sections/parts';
import { BoardColumn, FullScreen } from '../../rush/sections/RunScreen';
import { puzzleToPgn, RushBoard, RushBoardApi } from '../../rush/sections/RushBoard';
import { solveSpeed, TOTAL_PUZZLES } from '../assessment/model';
import { TEST_LOOK } from '../content';
import { OPPONENT_MOVE_MS, UseAssessmentResponse } from '../useAssessment';
import { formatSeconds } from './PuzzleReview';

/**
 * A solve moves on by itself after this long, enough to read the time and speed
 * bonus. A miss waits for the visitor.
 */
const SOLVED_PAUSE_MS = 1600;

/** "0:07", "1:15": the clock always shows minutes, so it doesn't jump in width. */
function formatClock(seconds: number): string {
    const whole = Math.max(0, Math.floor(seconds));
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/**
 * Time on the current puzzle, counted like the score counts it: from the
 * opponent's move. It stops when the puzzle is solved or missed.
 */
function PuzzleClock({ puzzleId, stopped }: { puzzleId: string; stopped: boolean }) {
    const [startedAt, setStartedAt] = useState(() => Date.now() + OPPONENT_MOVE_MS);
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const start = Date.now() + OPPONENT_MOVE_MS;
        setStartedAt(start);
        setNow(Date.now());
    }, [puzzleId]);

    useEffect(() => {
        if (stopped) {
            return;
        }
        const interval = setInterval(() => setNow(Date.now()), 250);
        return () => clearInterval(interval);
    }, [stopped, puzzleId]);

    return (
        <Box component='span' role='timer' aria-label='Time on this puzzle'>
            <Condensed
                sx={{
                    fontSize: '1.05rem',
                    color: stopped ? MUTED : 'common.white',
                    fontVariantNumeric: 'tabular-nums',
                    letterSpacing: '0.04em',
                }}
            >
                {formatClock((now - startedAt) / 1000)}
            </Condensed>
        </Box>
    );
}

export function TestScreen({ test }: { test: UseAssessmentResponse }) {
    const { puzzle, outcome, index, next } = test;
    const board = useRef<RushBoardApi>(null);

    const orientation = useMemo(
        () => (puzzle ? puzzleToPgn(puzzle).orientation : 'white'),
        [puzzle],
    );

    useEffect(() => {
        if (outcome === 'solved') {
            const timer = setTimeout(next, SOLVED_PAUSE_MS);
            return () => clearTimeout(timer);
        }
        if (outcome === 'missed') {
            board.current?.showSolution();
        }
    }, [outcome, next]);

    if (test.phase === 'loading' || !puzzle) {
        return (
            <FullScreen label='Tactics test'>
                <Stack sx={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: 2 }}>
                    <CircularProgress sx={{ color: ORANGE }} />
                    <Typography sx={{ ...bodyFontSx, color: MUTED }}>
                        Setting up the board
                    </Typography>
                </Stack>
            </FullScreen>
        );
    }

    const speed = test.lastResponse ? solveSpeed(test.lastResponse) : undefined;
    const status =
        outcome === 'solved'
            ? 'Solved'
            : outcome === 'missed'
              ? 'Missed. Here is the solution.'
              : `${orientation === 'white' ? 'White' : 'Black'} to move`;
    const statusColor =
        outcome === 'solved' ? SUCCESS : outcome === 'missed' ? DANGER : 'common.white';
    const isLast = index + 1 >= TOTAL_PUZZLES;

    return (
        <FullScreen label='Tactics test'>
            <BoardColumn>
                <LinearProgress
                    variant='determinate'
                    value={((index + (outcome ? 1 : 0)) / TOTAL_PUZZLES) * 100}
                    aria-label='Progress'
                    sx={{
                        height: 6,
                        bgcolor: 'rgba(255,255,255,0.12)',
                        '& .MuiLinearProgress-bar': { bgcolor: ORANGE },
                    }}
                />
                <Stack
                    direction='row'
                    sx={{
                        px: 2,
                        minHeight: 48,
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1,
                    }}
                >
                    <Condensed
                        sx={{
                            fontSize: '1.05rem',
                            color: MUTED,
                            letterSpacing: '0.04em',
                            textTransform: 'uppercase',
                        }}
                    >
                        <Box component='span' sx={{ color: TEST_LOOK[test.test].color }}>
                            {TEST_LOOK[test.test].label}
                        </Box>{' '}
                        · Puzzle {index + 1} of {TOTAL_PUZZLES}
                    </Condensed>
                    <Stack direction='row' sx={{ alignItems: 'center', gap: 1.5 }}>
                        <PuzzleClock puzzleId={puzzle.id} stopped={!!outcome} />
                        <Button onClick={test.quit} sx={{ minHeight: 44, mr: -1, color: MUTED }}>
                            Quit
                        </Button>
                    </Stack>
                </Stack>
                <Stack
                    direction='row'
                    sx={{ px: 2, pb: 1.5, minHeight: 52, alignItems: 'center', gap: 2 }}
                >
                    <Box role='status' sx={{ flexGrow: 1 }}>
                        <Condensed sx={{ fontSize: '1.6rem', color: statusColor }}>
                            {status}
                        </Condensed>
                        {/* Always there, so the board doesn't move down when a solve adds the time. */}
                        <Typography variant='body2' sx={{ ...bodyFontSx, color: MUTED }}>
                            {outcome === 'solved' && test.lastResponse && speed ? (
                                <>
                                    {formatSeconds(test.lastResponse.seconds)} · average{' '}
                                    {formatSeconds(speed.averageSeconds)} ·{' '}
                                    <Box
                                        component='span'
                                        sx={{
                                            color: speed.fast ? ORANGE : 'inherit',
                                            fontWeight: 600,
                                        }}
                                    >
                                        {speed.label}
                                    </Box>
                                </>
                            ) : (
                                '\u00a0'
                            )}
                        </Typography>
                    </Box>
                    {!outcome && (
                        <Button
                            variant='outlined'
                            color='inherit'
                            onClick={test.miss}
                            sx={{ minHeight: 44, flexShrink: 0, color: MUTED }}
                        >
                            I don’t see it
                        </Button>
                    )}
                    {outcome === 'missed' && (
                        <Button
                            variant='contained'
                            color='dojoOrange'
                            onClick={next}
                            sx={{ minHeight: 44, flexShrink: 0, fontWeight: 600 }}
                        >
                            {isLast ? 'See my rating' : 'Next puzzle'}
                        </Button>
                    )}
                </Stack>
                <Box>
                    <RushBoard
                        key={puzzle.id}
                        ref={board}
                        puzzle={puzzle}
                        onComplete={test.solve}
                        onWrongMove={test.miss}
                    />
                </Box>
                <Typography
                    variant='body2'
                    sx={{ ...bodyFontSx, px: 2, pt: 1.5, color: MUTED, textAlign: 'center' }}
                >
                    Take your time to be sure. A miss costs more than a slow solve.
                </Typography>
            </BoardColumn>
        </FullScreen>
    );
}
