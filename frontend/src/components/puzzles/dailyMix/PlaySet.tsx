import { answerDailyMix, checkDailyMix } from '@/api/dojoDrillsApi';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import {
    DAILY_MIX_SIZE,
    DailyMixSet,
    dailyMixTimeLeft,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { Box, Stack, Typography } from '@mui/material';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatTime } from './dailyMixText';
import { EvalDrop } from './EvalDrop';
import { Marks } from './Marks';
import { afterMoves, MixBoard } from './MixBoard';
import { useMixSounds, useSoundsOverMusic } from './mixSounds';
import { RIGHT, WRONG } from './shareCard';
import { MoveLoss, useMoveLoss } from './useMoveLoss';
import { useSolveTime } from './useSolveTime';

/** How long right shows before the next puzzle. */
const PAUSE_MS = 900;

/** How long a wrong move shows once the eval bar has what it gave away. */
const LOSS_MS = 2600;

/** How long to wait for the eval bar, before the next puzzle comes without it. */
const LOSS_WAIT_MS = 4000;

/** How long to wait before the end of the time is sent again, if it could not be saved. */
const RETRY_MS = 5000;

/** The clock turns red for the last minute. */
const LAST_MS = 60_000;

/** The size of the board and the panel beside or under it. */
export const layoutSx = {
    display: 'grid',
    gap: { xs: 2, md: 4 },
    justifyContent: 'center',
    gridTemplateColumns: {
        xs: 'min(100%, calc(100dvh - var(--navbar-height) - 210px))',
        md: 'minmax(0, min(620px, calc(100dvh - var(--navbar-height) - 140px))) 320px',
    },
} as const;

/** Plays a set: one move per puzzle, and then the next one. */
export function PlaySet({
    set,
    onAnswer,
}: {
    set: DailyMixSet;
    /** Called with the updated set after every answer, once right or wrong has been shown. */
    onAnswer: (set: DailyMixSet) => void;
}) {
    const { user } = useAuth();
    const signedIn = Boolean(user);
    const request = useRequest();
    const { onStart, onSuccess, onFailure } = request;
    /** The move just played, and the updated set once it has been judged. */
    const [played, setPlayed] = useState<{ move: string; next?: DailyMixSet }>();
    /** What the wrong move just played gave away. */
    const [loss, setLoss] = useState<MoveLoss>();
    const findLoss = useMoveLoss();
    const { playAnswer } = useMixSounds();
    useSoundsOverMusic();

    const index = set.answers.length;
    const puzzle = set.puzzles[index];
    const orientation = puzzle.fen.split(' ')[1] === 'w' ? 'white' : 'black';
    const correct = played?.next?.answers[index]?.correct;
    const { shown, now, clear } = useSolveTime(
        `daily-mix-time:${user?.username ?? 'guest'}:${set.date}:${set.level}:${index}`,
        !played,
    );

    const onMove = useCallback(
        (move: string) => {
            const ms = Math.round(now());
            setPlayed({ move });
            onStart();
            const { date, level } = set;
            const answer = signedIn
                ? answerDailyMix({
                      date,
                      level,
                      index,
                      move,
                      ms,
                      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                  })
                : checkDailyMix({
                      date,
                      level,
                      answers: [
                          ...set.answers.map((a) => ({ move: a.move, ms: a.ms })),
                          { move, ms },
                      ],
                  });
            answer
                .then(({ data }) => {
                    onSuccess();
                    clear();
                    setPlayed({ move, next: data });
                    playAnswer(data.answers[index].correct);
                })
                .catch((err: unknown) => {
                    // The move was not saved: take it back, so it can be played again.
                    onFailure(err);
                    setPlayed(undefined);
                });
        },
        [set, signedIn, index, now, clear, playAnswer, onStart, onSuccess, onFailure],
    );

    useEffect(() => {
        const next = played?.next;
        if (!next) return;
        const goOn = () => {
            onAnswer(next);
            setPlayed(undefined);
            setLoss(undefined);
        };
        const { move } = played;
        const wrong = move && !next.answers[index].correct;
        let timer = setTimeout(goOn, wrong ? LOSS_WAIT_MS : PAUSE_MS);
        let left = false;
        if (wrong) {
            void findLoss(puzzle.fen, move).then((found) => {
                if (left) return;
                clearTimeout(timer);
                setLoss(found ?? undefined);
                timer = setTimeout(goOn, found ? LOSS_MS : PAUSE_MS);
            });
        }
        return () => {
            left = true;
            clearTimeout(timer);
        };
    }, [played, onAnswer, index, puzzle.fen, findLoss]);

    const spent = played?.next?.answers[index]?.ms ?? shown;
    const left = Math.max(0, dailyMixTimeLeft(set.answers) - spent);
    const timeUp = left === 0;

    // Without a move, the server ends the set. The clock ticks on, so a failure is tried again.
    const sentAt = useRef(-RETRY_MS);
    useEffect(() => {
        if (!timeUp || played || performance.now() - sentAt.current < RETRY_MS) return;
        sentAt.current = performance.now();
        onMove('');
    }, [timeUp, played, shown, onMove]);

    const marks = useMemo(
        () =>
            Array.from({ length: DAILY_MIX_SIZE }, (_, i) =>
                i === index ? correct : set.answers[i]?.correct,
            ),
        [set.answers, index, correct],
    );
    const color = orientation === 'white' ? 'White' : 'Black';

    return (
        <Box sx={layoutSx}>
            <PlayBoard
                fen={puzzle.fen}
                last={puzzle.last}
                orientation={orientation}
                played={played?.move}
                correct={correct}
                onMove={onMove}
            />
            <Stack
                sx={{ gap: 2, alignItems: { xs: 'center', md: 'flex-start' }, pt: { md: 1 } }}
                aria-live='polite'
            >
                <Marks marks={marks} current={index} />
                <Typography variant='h5' sx={{ fontWeight: 600 }}>
                    {timeUp
                        ? 'Time’s up'
                        : correct === undefined
                          ? `${color} to move`
                          : correct
                            ? 'Correct!'
                            : 'Wrong'}
                </Typography>
                {correct === false && played?.move ? (
                    <EvalDrop loss={loss} />
                ) : (
                    <Typography
                        role='timer'
                        aria-live='off'
                        sx={{
                            fontSize: '1.5rem',
                            fontVariantNumeric: 'tabular-nums',
                            color: left < LAST_MS ? 'error.main' : undefined,
                        }}
                    >
                        {formatTime(left)}
                    </Typography>
                )}
            </Stack>
            <RequestSnackbar request={request} />
        </Box>
    );
}

/** The board of the current puzzle, with the move just played on it. */
function PlayBoard({
    fen,
    last,
    orientation,
    played,
    correct,
    onMove,
}: {
    fen: string;
    last: string;
    orientation: 'white' | 'black';
    played?: string;
    correct?: boolean;
    onMove: (uci: string) => void;
}) {
    const position = useMemo(
        () => (played ? { fen: afterMoves(fen, [played]), last: played } : { fen, last }),
        [fen, last, played],
    );
    const ring = correct === undefined ? 'transparent' : correct ? RIGHT : WRONG;
    return (
        <Box
            sx={{
                // The board is always a multiple of 8 pixels wide.
                width: 'round(down, 100%, 8px)',
                height: 'fit-content',
                mx: 'auto',
                boxShadow: `0 0 0 4px ${ring}`,
            }}
        >
            <MixBoard
                {...position}
                orientation={orientation}
                onMove={played !== undefined ? undefined : onMove}
            />
        </Box>
    );
}
