import Board, {
    BoardApi,
    PrimitiveMove,
    reconcile,
    toColor,
    toDests,
    toShapes,
} from '@/board/Board';
import { ChessContext } from '@/board/pgn/PgnBoard';
import { Chess } from '@jackstenglein/chess';
import { Box } from '@mui/material';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Side } from './courseEditor';

export type SolveStatus =
    | { kind: 'empty' }
    | { kind: 'freePlay'; toMove?: 'white' | 'black' }
    | { kind: 'prompt'; toMove: 'white' | 'black' }
    | { kind: 'wrong'; toMove: 'white' | 'black'; feedback?: string }
    | { kind: 'correct' }
    | { kind: 'complete' }
    | { kind: 'givenUp' };

export interface SolveBoardProps {
    pgn: string;
    side: Side | 'both';
    givenUp?: boolean;
    onStatus: (status: SolveStatus) => void;
    onComplete: () => void;
}

const REPLY_DELAY_MS = 300;
const WRONG_MOVE_MS = 600;
/** Like PuzzleBoard, stop at a move with a numeric annotation glyph in this range. */
const OPTIONAL_NAG_MIN = 10;
const OPTIONAL_NAG_MAX = 140;

/** Ignore moves during replies and takebacks. */
interface Run {
    phase: 'solving' | 'waiting' | 'complete' | 'givenUp' | 'empty' | 'freePlay';
    timer?: ReturnType<typeof setTimeout>;
}

/** Only one timer can run for a reply, takeback or return to the prompt. */
function schedule(r: Run, fn: () => void, ms: number) {
    clearTimeout(r.timer);
    r.timer = setTimeout(fn, ms);
}

function showPosition(board: BoardApi, chess: Chess, movable: boolean) {
    const last = chess.currentMove();
    board.set({
        fen: chess.fen(),
        turnColor: toColor(chess),
        lastMove: last ? [last.from, last.to] : [],
        movable: movable
            ? { color: toColor(chess), dests: toDests(chess) }
            : { color: undefined, dests: undefined },
        drawable: { shapes: toShapes(chess) },
    });
}

function freePlayStatus(chess: Chess): SolveStatus {
    if (chess.isCheckmate() || chess.isStalemate()) return { kind: 'freePlay' };
    return { kind: 'freePlay', toMove: toColor(chess) };
}

function lineEnds(chess: Chess, playBothSides: boolean): boolean {
    return (
        chess.lastMove() === chess.currentMove() ||
        (!playBothSides && chess.hasNagInRange(OPTIONAL_NAG_MIN, OPTIONAL_NAG_MAX))
    );
}

/**
 * The board plays the opponent's replies and takes back incorrect moves after a short delay.
 * Change the board key for each new PGN because the board reads it only on mount.
 */
export function SolveBoard({ pgn, side, givenUp, onStatus, onComplete }: SolveBoardProps) {
    const playBothSides = side === 'both';
    const [chess] = useState(() => new Chess());
    const [board, setBoard] = useState<BoardApi>();
    const run = useRef<Run>({ phase: 'solving' });
    // Read current callbacks without rebinding onMove.
    const callbacks = useRef({ onStatus, onComplete });
    useEffect(() => {
        callbacks.current = { onStatus, onComplete };
    });
    const context = useMemo(() => ({ chess, board }), [chess, board]);

    useEffect(() => {
        const current = run.current;
        return () => clearTimeout(current.timer);
    }, []);

    useEffect(() => {
        if (!givenUp || !board) return;
        clearTimeout(run.current.timer);
        run.current.phase = 'givenUp';
        showPosition(board, chess, false);
    }, [givenUp, board, chess]);

    const onInitialize = useCallback(
        (board: BoardApi, chess: Chess) => {
            chess.loadPgn(pgn);
            const freePlay = !playBothSides && !chess.lastMove();
            const tags = chess.header().tags;
            // Without SetUp, seeking to the start ignores the diagram's FEN.
            if (freePlay && tags.FEN && !tags.SetUp) chess.setHeader('SetUp', '1');
            chess.seek(null);
            const first = chess.nextMove();
            if (first && side !== 'both' && side !== toColor(chess)) {
                chess.seek(first);
            }
            board.set({
                orientation: side === 'both' ? 'white' : side,
                movable: { free: false },
                premovable: { enabled: false },
            });
            setBoard(board);
            if (freePlay) {
                chess.disableNullMoves = true;
                run.current.phase = 'freePlay';
                showPosition(board, chess, true);
                callbacks.current.onStatus(freePlayStatus(chess));
                return;
            }
            const empty = lineEnds(chess, playBothSides);
            run.current.phase = empty ? 'empty' : 'solving';
            showPosition(board, chess, !empty);
            callbacks.current.onStatus(
                empty ? { kind: 'empty' } : { kind: 'prompt', toMove: toColor(chess) },
            );
        },
        [pgn, side, playBothSides],
    );

    const complete = (board: BoardApi, chess: Chess) => {
        clearTimeout(run.current.timer);
        run.current.phase = 'complete';
        showPosition(board, chess, true);
        callbacks.current.onStatus({ kind: 'complete' });
        callbacks.current.onComplete();
    };

    const onMove = useCallback(
        (board: BoardApi, chess: Chess, move: PrimitiveMove) => {
            const r = run.current;
            const candidate = { from: move.orig, to: move.dest, promotion: move.promotion };
            if (r.phase === 'complete' || r.phase === 'freePlay') {
                chess.move(candidate);
                reconcile(chess, board);
                if (r.phase === 'freePlay') {
                    callbacks.current.onStatus(freePlayStatus(chess));
                }
                return;
            }
            if (r.phase !== 'solving') {
                return;
            }
            if (!chess.isMainline(candidate)) {
                // Use the author's comment on this variation as feedback.
                const known = chess.move(candidate, { existingOnly: true, skipSeek: true });
                r.phase = 'waiting';
                board.set({ movable: { color: undefined, dests: undefined } });
                callbacks.current.onStatus({
                    kind: 'wrong',
                    toMove: toColor(chess),
                    feedback: known?.commentAfter || undefined,
                });
                schedule(
                    r,
                    () => {
                        r.phase = 'solving';
                        showPosition(board, chess, true);
                    },
                    WRONG_MOVE_MS,
                );
                return;
            }
            chess.seek(chess.nextMove());
            if (lineEnds(chess, playBothSides)) {
                complete(board, chess);
                return;
            }
            callbacks.current.onStatus({ kind: 'correct' });
            if (playBothSides) {
                showPosition(board, chess, true);
                schedule(
                    r,
                    () => callbacks.current.onStatus({ kind: 'prompt', toMove: toColor(chess) }),
                    REPLY_DELAY_MS,
                );
                return;
            }
            r.phase = 'waiting';
            showPosition(board, chess, false);
            schedule(
                r,
                () => {
                    const reply = chess.nextMove();
                    if (!reply) {
                        complete(board, chess);
                        return;
                    }
                    chess.seek(reply);
                    board.move(reply.from, reply.to);
                    r.phase = 'solving';
                    if (lineEnds(chess, playBothSides)) {
                        complete(board, chess);
                        return;
                    }
                    showPosition(board, chess, true);
                    callbacks.current.onStatus({ kind: 'prompt', toMove: toColor(chess) });
                },
                REPLY_DELAY_MS,
            );
        },
        [playBothSides],
    );

    return (
        <ChessContext.Provider value={context}>
            <Box sx={{ width: 1, aspectRatio: '1' }} data-testid='solve-board'>
                <Board onInitialize={onInitialize} onMove={onMove} />
            </Box>
        </ChessContext.Provider>
    );
}
