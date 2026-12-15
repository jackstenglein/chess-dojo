'use client';

import Board, {
    BoardApi,
    Chess,
    PrimitiveMove,
    reconcile,
    toColor,
    toDests,
} from '@/board/Board';
import { PieceSounds } from '@/board/pgn/boardTools/underboard/settings/ViewerSettings';
import { ChessContext } from '@/board/pgn/PgnBoard';
import { Status } from '@/board/puzzle/PuzzleBoard';
import { useBoardSound } from '@/board/sounds/useBoardSound';
import { Move } from '@jackstenglein/chess';
import { Box, Button, Stack, Typography } from '@mui/material';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocalStorage } from 'usehooks-ts';
import {
    type DrillPauseMode,
    repertoireCommentsForMove,
    shouldPauseAfterSolve,
} from './drillPause';
import {
    findOpponentReplyToFen,
    OPPONENT_REPLY_ANIM_MS,
    OPPONENT_REPLY_DELAY_MS,
} from './drillTransition';

export type DrillBoardOrientation = 'white' | 'black';

export type DrillGrade = {
    /** SM-2 quality 0–5. */
    rating: 0 | 1 | 2 | 3 | 4 | 5;
    /** True when the coach revealed the answer. */
    revealed: boolean;
    attempts: number;
    san?: string;
};

export type DrillBoardStatusInfo = {
    status: Status;
    san?: string;
    revealed: boolean;
    /** Whether this solve should pause before advancing (mode + comments). */
    effectivePause: boolean;
    /** Repertoire comment for the solved move, if any. */
    comment: string | null;
};

interface DrillCardBoardProps {
    fen: string;
    orientation: DrillBoardOrientation;
    bookSans: string[];
    onGraded: (grade: DrillGrade) => void;
    /** Pause After Solving mode from Settings. */
    pauseMode?: DrillPauseMode;
    /** Full repertoire PGN for comment lookup. */
    repertoirePgn?: string;
    /** FEN of the next drill card, if any — used to animate a same-line opponent reply. */
    nextFen?: string;
    onStatusChange?: (info: DrillBoardStatusInfo) => void;
}

/**
 * Single-position drill board patterned after course PuzzleBoard:
 * play the repertoire move, retry on miss, or reveal then continue.
 * When the next card continues the same line, animates the opponent reply
 * before advancing.
 */
export default function DrillCardBoard({
    fen,
    orientation,
    bookSans,
    onGraded,
    pauseMode = 'always',
    repertoirePgn = '',
    nextFen,
    onStatusChange,
}: DrillCardBoardProps) {
    const [board, setBoard] = useState<BoardApi>();
    const [chess] = useState(() => new Chess());
    const [status, setStatus] = useState<Status>(Status.WaitingForMove);
    const [move, setMove] = useState<Move | null>(null);
    const [revealed, setRevealed] = useState(false);
    const [animatingReply, setAnimatingReply] = useState(false);
    const attemptsRef = useRef(0);
    const gradedRef = useRef(false);
    const book = useMemo(() => new Set(bookSans), [bookSans]);
    // Board only plays sounds via defaultOnMove; a custom onMove must call playSound itself.
    const [pieceSoundsEnabled] = useLocalStorage<boolean>(PieceSounds.key, PieceSounds.default);
    const { playSound } = useBoardSound(pieceSoundsEnabled);

    const solvedSan = move?.san ?? (revealed ? bookSans[0] : undefined);
    const comment = useMemo(() => {
        if (!solvedSan || !repertoirePgn.trim()) {
            return null;
        }
        return repertoireCommentsForMove(repertoirePgn, fen, solvedSan);
    }, [repertoirePgn, fen, solvedSan]);
    const effectivePause = shouldPauseAfterSolve(pauseMode, Boolean(comment));

    const applyStartPosition = useCallback(
        (boardApi: BoardApi | undefined, chessApi: Chess) => {
            chessApi.load(fen);
            boardApi?.set({
                fen: chessApi.fen(),
                turnColor: toColor(chessApi),
                orientation,
                lastMove: [],
                movable: {
                    color: toColor(chessApi),
                    dests: toDests(chessApi),
                    free: false,
                },
                premovable: { enabled: false },
            });
            setStatus(Status.WaitingForMove);
            setMove(null);
            setRevealed(false);
            setAnimatingReply(false);
            gradedRef.current = false;
        },
        [fen, orientation],
    );

    const onInitialize = useCallback(
        (boardApi: BoardApi, chessApi: Chess) => {
            attemptsRef.current = 0;
            applyStartPosition(boardApi, chessApi);
            setBoard(boardApi);
        },
        [applyStartPosition],
    );

    useEffect(() => {
        attemptsRef.current = 0;
        gradedRef.current = false;
        if (board && chess) {
            applyStartPosition(board, chess);
        }
        // Reset when the card identity changes (fen / allowed answers).
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fen, bookSans, board, chess, applyStartPosition]);

    useEffect(() => {
        onStatusChange?.({
            status,
            san: move?.san,
            revealed,
            effectivePause,
            comment,
        });
    }, [status, move, revealed, effectivePause, comment, onStatusChange]);

    const finish = useCallback(
        (san?: string, wasRevealed = revealed) => {
            if (gradedRef.current) {
                return;
            }
            gradedRef.current = true;
            const attempts = Math.max(1, attemptsRef.current);
            let rating: DrillGrade['rating'] = 4;
            if (wasRevealed) {
                rating = 1;
            } else if (attempts > 1) {
                rating = 3;
            }
            setStatus(Status.Complete);

            const grade: DrillGrade = {
                rating,
                revealed: wasRevealed,
                attempts,
                san,
            };
            const advance = () => onGraded(grade);

            // Animate opponent reply when the next card continues this line.
            const reply =
                nextFen && board ? findOpponentReplyToFen(chess.fen(), nextFen) : null;
            if (!reply || !board) {
                advance();
                return;
            }

            setAnimatingReply(true);
            window.setTimeout(() => {
                const played = chess.move(reply.san);
                if (!played) {
                    setAnimatingReply(false);
                    advance();
                    return;
                }
                playSound(played, chess.isCheck());
                board.set({
                    fen: chess.fen(),
                    turnColor: toColor(chess),
                    lastMove: [played.from, played.to],
                    movable: { color: undefined, dests: new Map() },
                });
                window.setTimeout(() => {
                    setAnimatingReply(false);
                    advance();
                }, OPPONENT_REPLY_ANIM_MS);
            }, OPPONENT_REPLY_DELAY_MS);
        },
        [onGraded, revealed, nextFen, board, chess, playSound],
    );

    // Auto-advance when effective pause is off and the position is resolved.
    useEffect(() => {
        if (effectivePause || status !== Status.CorrectMove) {
            return;
        }
        const t = window.setTimeout(() => {
            finish(move?.san, revealed);
        }, 450);
        return () => window.clearTimeout(t);
    }, [effectivePause, status, move, revealed, finish]);

    const onMove = useCallback(
        (boardApi: BoardApi, chessApi: Chess, primMove: PrimitiveMove) => {
            if (status !== Status.WaitingForMove) {
                return;
            }
            const played = chessApi.move({
                from: primMove.orig,
                to: primMove.dest,
                promotion: primMove.promotion,
            });
            if (!played) {
                return;
            }
            attemptsRef.current += 1;
            const isCorrect = book.has(played.san);
            playSound(played, chessApi.isCheck());

            if (isCorrect) {
                reconcile(chessApi, boardApi);
                boardApi.set({
                    fen: chessApi.fen(),
                    turnColor: toColor(chessApi),
                    lastMove: [played.from, played.to],
                    movable: { color: undefined, dests: new Map() },
                });
                setMove(played);
                setStatus(Status.CorrectMove);
                return;
            }

            boardApi.set({
                fen: chessApi.fen(),
                turnColor: toColor(chessApi),
                lastMove: [played.from, played.to],
                movable: { color: undefined, dests: new Map() },
            });
            setMove(played);
            setStatus(Status.IncorrectMove);
        },
        [book, status, playSound],
    );

    const onRetry = () => {
        applyStartPosition(board, chess);
    };

    const onReveal = () => {
        const targetSan = bookSans[0];
        if (!targetSan) {
            finish(undefined, true);
            return;
        }
        chess.load(fen);
        const played = chess.move(targetSan);
        setRevealed(true);
        if (!played) {
            finish(targetSan, true);
            return;
        }
        playSound(played, chess.isCheck());
        board?.set({
            fen: chess.fen(),
            turnColor: toColor(chess),
            lastMove: [played.from, played.to],
            movable: { color: undefined, dests: new Map() },
            orientation,
        });
        setMove(played);
        setStatus(Status.CorrectMove);
    };

    const chessContext = useMemo(
        () => ({ chess, board, orientation }),
        [chess, board, orientation],
    );

    return (
        <ChessContext.Provider value={chessContext}>
            <Stack spacing={2}>
                <Box sx={{ aspectRatio: 1, width: 1, maxWidth: 560, mx: 'auto' }}>
                    <Board
                        key={fen}
                        onInitialize={onInitialize}
                        onMove={onMove}
                        config={{ fen, orientation }}
                    />
                </Box>

                {status === Status.IncorrectMove && (
                    <Stack spacing={1}>
                        <Typography color='error'>Incorrect — try again or reveal.</Typography>
                        <Stack direction='row' spacing={1}>
                            <Button variant='contained' color='error' onClick={onRetry}>
                                Retry
                            </Button>
                            <Button
                                variant='outlined'
                                onClick={onReveal}
                                disabled={!bookSans.length}
                            >
                                Reveal {bookSans[0] ? `(${bookSans[0]})` : ''}
                            </Button>
                        </Stack>
                    </Stack>
                )}

                {status === Status.CorrectMove && (
                    <Stack spacing={1}>
                        <Typography color='success.main'>
                            {revealed
                                ? `Revealed: ${move?.san ?? bookSans[0]}`
                                : `Correct: ${move?.san}`}
                        </Typography>
                        {effectivePause && comment && (
                            <Box
                                sx={{
                                    px: 1.5,
                                    py: 1.25,
                                    borderRadius: 2,
                                    bgcolor: 'action.hover',
                                    whiteSpace: 'pre-wrap',
                                }}
                            >
                                <Typography variant='caption' color='text.secondary' fontWeight={600}>
                                    Comment
                                </Typography>
                                <Typography variant='body2'>{comment}</Typography>
                            </Box>
                        )}
                        {effectivePause && (
                            <Button
                                variant='contained'
                                color='success'
                                onClick={() => finish(move?.san, revealed)}
                            >
                                Next position
                            </Button>
                        )}
                    </Stack>
                )}

                {animatingReply && (
                    <Typography color='text.secondary'>Opponent replies…</Typography>
                )}
            </Stack>
        </ChessContext.Provider>
    );
}
