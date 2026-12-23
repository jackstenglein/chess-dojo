import Board, { BoardApi, PrimitiveMove, toColor, toDests, toShapes } from '@/board/Board';
import { ChessContext } from '@/board/pgn/PgnBoard';
import { Chess } from '@jackstenglein/chess';
import { Box } from '@mui/material';
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
    initialLessonState,
    LessonEvent,
    LessonState,
    readLesson,
    reduceLesson,
} from './courseEditor';
import { LESSON_BOARD_ID, LessonControls } from './LessonCard';
import type { LessonStatsSource } from './lessonStats';
import { PracticeLayout } from './PracticeLayout';
import { useLessonStats } from './useLessonStats';
import { StudyBoard } from './useStudy';

function showPosition(board: BoardApi, chess: Chess, state: LessonState) {
    const last = chess.currentMove();
    const solution = state.phase === 'turn' && state.moveShown ? state.step.expected : undefined;
    board.set({
        fen: chess.fen(),
        turnColor: toColor(chess),
        lastMove: last ? [last.from, last.to] : [],
        movable:
            state.phase === 'turn'
                ? { color: state.lesson.plan.side, dests: toDests(chess) }
                : { color: undefined, dests: undefined },
        drawable: {
            shapes: toShapes(chess),
            autoShapes: solution
                ? [{ orig: solution.from, dest: solution.to, brush: 'green' }]
                : [],
        },
    });
}

export function LessonBoard({
    board,
    panel,
    onComplete,
    statsSource,
}: {
    board: StudyBoard;
    panel: (status: LessonControls & { kind: 'lesson' }) => ReactNode;
    onComplete: () => void;
    /** The course item to collect anonymous statistics for. Omit for personal boards. */
    statsSource?: LessonStatsSource;
}) {
    const recordStats = useLessonStats(statsSource);
    const [chess] = useState(() => {
        const game = new Chess({ pgn: board.latestPgn() });
        game.seek(null);
        return game;
    });
    const [state, setState] = useState(() =>
        initialLessonState(readLesson(chess, { mode: 'lesson', side: board.orientation })),
    );
    // Move and timer callbacks can arrive before React renders the next position.
    const current = useRef(state);
    const ground = useRef<BoardApi>(undefined);
    const frame = useRef<HTMLDivElement>(null);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    const completed = useRef(false);
    const complete = useRef(onComplete);
    useEffect(() => {
        complete.current = onComplete;
    }, [onComplete]);
    useEffect(() => () => clearTimeout(timer.current), []);

    const send = useCallback(
        function dispatch(event: LessonEvent) {
            const api = ground.current;
            if (!api) return;
            const previous = current.current;
            const result = reduceLesson(previous, event);
            if (result.state !== previous) {
                current.current = result.state;
                setState(result.state);
                if (event.type === 'move') chess.move(event.move);
                if (event.type === 'reset') chess.seek(null);
            }
            for (const effect of result.effects) {
                switch (effect.type) {
                    case 'play':
                        chess.seek(effect.move);
                        break;
                    case 'takeBack':
                        chess.seek(chess.previousMove());
                        break;
                    case 'timer':
                        clearTimeout(timer.current);
                        timer.current = setTimeout(
                            () => dispatch({ type: 'timeout', token: effect.token }),
                            effect.ms,
                        );
                        break;
                    case 'complete':
                        if (!completed.current) {
                            completed.current = true;
                            complete.current();
                        }
                        break;
                }
            }
            if (result.state !== previous) showPosition(api, chess, result.state);
            recordStats(previous, event, result);
        },
        [chess, recordStats],
    );

    const onInitialize = useCallback(
        (api: BoardApi) => {
            ground.current = api;
            api.set({
                orientation: board.orientation,
                premovable: { enabled: false },
                drawable: { enabled: false },
            });
            showPosition(api, chess, current.current);
            // The player ignores this once the lesson is running.
            send({ type: 'start' });
        },
        [board.orientation, chess, send],
    );

    const onMove = useCallback(
        (_board: BoardApi, _chess: Chess, move: PrimitiveMove) => {
            // Chessground prevents the default focus change, so a control used before the move,
            // such as a catalog row, would keep focus and receive Space.
            frame.current?.focus({ preventScroll: true });
            send({
                type: 'move',
                move: { from: move.orig, to: move.dest, promotion: move.promotion },
            });
        },
        [send],
    );

    return (
        <PracticeLayout
            mode='lesson'
            boardKey={board.key}
            board={
                <ChessContext.Provider value={{ chess, orientation: board.orientation }}>
                    <Box
                        ref={frame}
                        id={LESSON_BOARD_ID}
                        tabIndex={-1}
                        data-testid='lesson-board'
                        sx={{ width: 1, aspectRatio: '1', outline: 'none' }}
                    >
                        <Board onInitialize={onInitialize} onMove={onMove} />
                    </Box>
                </ChessContext.Provider>
            }
            panel={panel({ kind: 'lesson', state, send })}
        />
    );
}
