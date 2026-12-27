import { Close } from '@mui/icons-material';
import { Box, Button, CircularProgress, IconButton, Stack, Typography } from '@mui/material';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Body, Condensed, MUTED, ORANGE } from '../../class/sections/shared';
import {
    bodyFontSx,
    DANGER,
    primaryButtonSx,
    secondaryButtonSx,
    SUCCESS,
} from '../../rush/sections/parts';
import { BoardColumn, FullScreen } from '../../rush/sections/RunScreen';
import { puzzleToPgn, RushBoard, RushBoardApi, solutionText } from '../../rush/sections/RushBoard';
import { AssessmentResponse, solveSpeed, testOf } from '../assessment/model';
import { AssessmentPack, findPuzzle, loadPack } from '../assessment/selection';
import { AREA_LABELS } from '../content';

type Progress = 'solving' | 'solved' | 'shown';

/**
 * Steps through every puzzle of the finished test, with what happened on it. The
 * visitor can try each one again, with no clock, or ask for the solution.
 */
export function PuzzleReview({
    responses,
    initialIndex,
    onClose,
}: {
    responses: AssessmentResponse[];
    initialIndex: number;
    onClose: () => void;
}) {
    const [pack, setPack] = useState<AssessmentPack>();
    const [loadFailed, setLoadFailed] = useState(false);
    const [index, setIndex] = useState(initialIndex);
    const [progress, setProgress] = useState<Progress>('solving');
    const boardRef = useRef<RushBoardApi>(null);

    useEffect(() => {
        loadPack(testOf(responses)).then(setPack, () => setLoadFailed(true));
    }, [responses]);

    const response = responses[index];
    const puzzle = useMemo(
        () => (pack && response ? findPuzzle(pack, response.area, response.puzzleId) : undefined),
        [pack, response],
    );
    const orientation = useMemo(
        () => (puzzle ? puzzleToPgn(puzzle).orientation : 'white'),
        [puzzle],
    );

    const goTo = (next: number) => {
        setProgress('solving');
        setIndex(next);
    };

    const showSolution = () => {
        boardRef.current?.showSolution();
        setProgress('shown');
    };

    const isFirst = index === 0;
    const isLast = index === responses.length - 1;

    return (
        <FullScreen label='Review your puzzles'>
            <BoardColumn>
                <Stack
                    direction='row'
                    sx={{
                        px: 2,
                        minHeight: 48,
                        alignItems: 'center',
                        justifyContent: 'space-between',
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
                        Puzzle {index + 1} of {responses.length}
                        {response && ` · ${AREA_LABELS[response.area]}`}
                    </Condensed>
                    <IconButton
                        aria-label='Back to my result'
                        onClick={onClose}
                        sx={{ width: 44, height: 44, mr: -1, color: MUTED }}
                    >
                        <Close />
                    </IconButton>
                </Stack>

                {response && (
                    <Stack
                        direction='row'
                        sx={{
                            px: 2,
                            pb: 1.25,
                            alignItems: 'baseline',
                            justifyContent: 'space-between',
                            gap: 2,
                        }}
                    >
                        <Condensed sx={{ fontSize: '1.5rem' }}>
                            {orientation === 'white' ? 'White to move' : 'Black to move'}
                        </Condensed>
                        <Typography variant='body2' sx={{ color: MUTED, textAlign: 'right' }}>
                            <Box
                                component='span'
                                sx={{ color: response.solved ? SUCCESS : DANGER, fontWeight: 600 }}
                            >
                                {response.solved
                                    ? `Solved in ${formatSeconds(response.seconds)}`
                                    : 'Missed'}
                            </Box>
                            {response.solved && (
                                <>
                                    {' · '}average{' '}
                                    {formatSeconds(solveSpeed(response)?.averageSeconds ?? 0)}
                                    {' · '}
                                    {solveSpeed(response)?.label}
                                </>
                            )}
                            {' · '}rated {response.rating}
                        </Typography>
                    </Stack>
                )}

                {puzzle ? (
                    <RushBoard
                        key={`${puzzle.id}-${index}`}
                        ref={boardRef}
                        puzzle={puzzle}
                        onComplete={() => setProgress('solved')}
                    />
                ) : (
                    <Stack
                        sx={{
                            aspectRatio: '1',
                            justifyContent: 'center',
                            alignItems: 'center',
                            gap: 2,
                        }}
                    >
                        {loadFailed || (pack && !puzzle) ? (
                            <Body>This puzzle could not be loaded.</Body>
                        ) : (
                            <CircularProgress sx={{ color: ORANGE }} />
                        )}
                    </Stack>
                )}

                <Box sx={{ px: 2, py: 2 }}>
                    <Box aria-live='polite' sx={{ minHeight: '3.4rem' }}>
                        {progress === 'solving' || !puzzle ? (
                            <Body sx={{ fontSize: '1.05rem' }}>
                                Try it again with no clock, or show the solution.
                            </Body>
                        ) : (
                            <>
                                <Condensed
                                    sx={{
                                        fontSize: '1.2rem',
                                        color: progress === 'solved' ? SUCCESS : ORANGE,
                                    }}
                                >
                                    {progress === 'solved' ? 'Solved' : 'The solution'}
                                </Condensed>
                                <Typography sx={{ ...bodyFontSx, mt: 0.25, fontSize: '1.05rem' }}>
                                    {solutionText(puzzle)}
                                </Typography>
                            </>
                        )}
                    </Box>

                    <Stack direction='row' sx={{ mt: 1.5, gap: 1.5 }}>
                        <Button
                            variant='outlined'
                            disabled={isFirst}
                            onClick={() => goTo(index - 1)}
                            sx={{ ...secondaryButtonSx, flex: 1, px: 1.5 }}
                        >
                            Previous
                        </Button>
                        {progress === 'solving' && puzzle && (
                            <Button
                                variant='outlined'
                                onClick={showSolution}
                                sx={{ ...secondaryButtonSx, flex: 1, px: 1.5 }}
                            >
                                Solution
                            </Button>
                        )}
                        <Button
                            variant='contained'
                            color='dojoOrange'
                            onClick={isLast ? onClose : () => goTo(index + 1)}
                            sx={{ ...primaryButtonSx, minHeight: 52, flex: 1, px: 1.5 }}
                        >
                            {isLast ? 'Done' : 'Next'}
                        </Button>
                    </Stack>
                </Box>
            </BoardColumn>
        </FullScreen>
    );
}

/** 7.4 → "7s", 75 → "1:15". */
export function formatSeconds(seconds: number): string {
    const whole = Math.max(1, Math.round(seconds));
    if (whole < 60) {
        return `${whole}s`;
    }
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
