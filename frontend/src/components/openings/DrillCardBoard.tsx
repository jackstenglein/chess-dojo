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
import { flushSync } from 'react-dom';
import { useLocalStorage } from 'usehooks-ts';
import {
    type DrillPauseMode,
    repertoireCommentsForMove,
    shouldPauseAfterSolve,
} from './drillPause';
import {
    findOpponentReplyToFen,
    isSameDrillBoardPosition,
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
    /** Square board size in px (fills available column / viewport). */
    boardSize?: number;
    onStatusChange?: (info: DrillBoardStatusInfo) => void;
}

/**
 * Single-position drill board patterned after course PuzzleBoard:
 * play the repertoire move, retry on miss, or reveal then continue.
 * When the next card continues the same line, animates the opponent reply
 * and reuses the same board instance (no remount / fen re-set).
 */
export default function DrillCardBoard({
    fen,
    orientation,
    bookSans,
    onGraded,
    pauseMode = 'always',
    repertoirePgn = '',
    nextFen,
    boardSize,
    onStatusChange,
}: DrillCardBoardProps) {
    const [board, setBoard] = useState<BoardApi>();
    const [chess] = useState(() => new Chess());
    const [status, setStatus] = useState<Status>(Status.WaitingForMove);
    const [move, setMove] = useState<Move | null>(null);
    const [revealed, setRevealed] = useState(false);
    const [animatingReply, setAnimatingReply] = useState(false);
    /**
     * FEN passed to Board config. Only updates on unrelated jumps so chessground
     * does not re-init after an animated same-line reply.
     */
    const [configFen, setConfigFen] = useState(fen);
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

    const enablePlay = useCallback(
        (boardApi: BoardApi, chessApi: Chess) => {
            boardApi.set({
                turnColor: toColor(chessApi),
                movable: {
                    color: toColor(chessApi),
                    dests: toDests(chessApi),
                    free: false,
                },
                premovable: { enabled: false },
            });
        },
        [],
    );

    const applyStartPosition = useCallback(
        (boardApi: BoardApi | undefined, chessApi: Chess, startFen: string) => {
            chessApi.load(startFen);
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
        [orientation],
    );

    const onInitialize = useCallback(
        (boardApi: BoardApi, chessApi: Chess) => {
            attemptsRef.current = 0;
            applyStartPosition(boardApi, chessApi, fen);
            setBoard(boardApi);
        },
        [applyStartPosition, fen],
    );

    useEffect(() => {
        attemptsRef.current = 0;
        gradedRef.current = false;
        if (!board) {
            return;
        }

        // Same-line handoff: board already shows this card after the opponent reply.
        if (isSameDrillBoardPosition(chess.fen(), fen)) {
            enablePlay(board, chess);
            setStatus(Status.WaitingForMove);
            setMove(null);
            setRevealed(false);
            setAnimatingReply(false);
            return;
        }

        // Unrelated jump: re-set the position (Board config fen update re-inits ground).
        setConfigFen(fen);
        applyStartPosition(board, chess, fen);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fen, bookSans, board, chess, applyStartPosition, enablePlay]);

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
                    // Keep non-interactive until the reply animation settles.
                    movable: { color: undefined, dests: new Map() },
                });
                window.setTimeout(() => {
                    setAnimatingReply(false);
                    // Advance card props first so bookSans/fen match the visible board,
                    // then enable moves in the same turn (no remount / fen re-set).
                    flushSync(() => {
                        advance();
                    });
                    if (isSameDrillBoardPosition(chess.fen(), nextFen ?? '')) {
                        gradedRef.current = false;
                        attemptsRef.current = 0;
                        enablePlay(board, chess);
                        setStatus(Status.WaitingForMove);
                        setMove(null);
                        setRevealed(false);
                    }
                }, OPPONENT_REPLY_ANIM_MS);
            }, OPPONENT_REPLY_DELAY_MS);
        },
        [onGraded, revealed, nextFen, board, chess, playSound, enablePlay],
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
        applyStartPosition(board, chess, fen);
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
                <Box
                    sx={{
                        width: boardSize ?? '100%',
                        height: boardSize ?? 'auto',
                        maxWidth: 1,
                        aspectRatio: boardSize ? undefined : 1,
                        mx: boardSize ? 0 : 'auto',
                    }}
                >
                    <Board
                        onInitialize={onInitialize}
                        onMove={onMove}
                        config={{ fen: configFen, orientation }}
                    />
                </Box>

                {status === Status.IncorrectMove && (
                    <Stack spacing={1} sx={{ width: boardSize ?? 1, maxWidth: 1 }}>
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

                {status === Status.CorrectMove && effectivePause && (
                    <Button
                        variant='contained'
                        color='success'
                        fullWidth
                        onClick={() => finish(move?.san, revealed)}
                        sx={{ width: boardSize ?? 1, maxWidth: 1 }}
                    >
                        Next position
                    </Button>
                )}

                {animatingReply && (
                    <Typography color='text.secondary' sx={{ width: boardSize ?? 1 }}>
                        Opponent replies…
                    </Typography>
                )}
            </Stack>
        </ChessContext.Provider>
    );
}
