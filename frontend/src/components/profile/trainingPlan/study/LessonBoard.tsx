import Board, { BoardApi, PrimitiveMove, toDests, toShapes } from '@/board/Board';
import { ChessContext } from '@/board/pgn/PgnBoard';
import { Chess, Move } from '@jackstenglein/chess';
import { Box } from '@mui/material';
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
    completedLessonState,
    initialLessonState,
    Lesson,
    LessonEvent,
    LessonResult,
    LessonState,
    readLesson,
    readMoveTexts,
    readPreface,
    reduceLesson,
    sameMove,
    studentStep,
} from './courseEditor';
import { LESSON_BOARD_ID, LessonControls, LessonPage, LessonReviewTarget } from './LessonCard';
import { lessonRevision, loadLessonProgress, saveLessonProgress } from './lessonProgress';
import type { LessonStatsSource, LessonStatsState } from './lessonStats';
import { PracticeLayout } from './PracticeLayout';
import { useLessonStats } from './useLessonStats';
import { StudyBoard } from './useStudy';

/** Guided steps allow only the indicated move. */
function movable(chess: Chess, state: LessonState) {
    const color = state.lesson.plan.side;
    if (state.phase === 'turn') return { color, dests: toDests(chess) };
    if (state.phase === 'guided') {
        const { from, to } = state.step.expected;
        return { color, dests: new Map([[from, [to]]]) };
    }
    return LOCKED;
}

const LOCKED = { color: undefined, dests: undefined };

function moveArrow({ from, to }: Move) {
    return { orig: from, dest: to, brush: 'green' };
}

/** The guided move the lesson indicates on a position. Null is the first position of the game. */
function guidedFrom(lesson: Lesson, position: Move | null): Move | undefined {
    const step = studentStep(lesson, position);
    return step?.guided ? step.expected : undefined;
}

/** The next move of the game, whoever plays it. */
function moveAfter(chess: Chess, position: Move | null): Move | null {
    return position ? position.next : (chess.history()[0] ?? null);
}

/** Once the lesson is complete, the student can also play either side's next move to go on. */
function movableInReview(chess: Chess, state: LessonState, { move }: LessonPage) {
    const next = moveAfter(chess, move);
    if (state.phase !== 'complete' || !next) return LOCKED;
    return {
        color: next.color === 'b' ? ('black' as const) : ('white' as const),
        dests: new Map([[next.from, [next.to]]]),
    };
}

/**
 * Authors drew arrows to show the move because Lichess has no guided moves. Hide those around a
 * guided move and keep the rest, such as threats and ideas.
 */
function drawings(chess: Chess, lesson: Lesson, position: Move | null) {
    const next = guidedFrom(lesson, position);
    const played = position && guidedFrom(lesson, position.previous);
    const guided = [next, played === position ? played : undefined];
    return {
        shapes: toShapes(chess, position).filter(
            ({ orig, dest }) => !guided.some((move) => move?.from === orig && move.to === dest),
        ),
        autoShapes: next && lesson.arrows ? [moveArrow(next)] : [],
    };
}

/** The preface keeps the author's drawings but does not give away the first move. */
function prefaceDrawings(chess: Chess, lesson: Lesson) {
    const first = (lesson.leadIn?.steps[0] ?? lesson.after(null))?.expected;
    return {
        shapes: toShapes(chess, null).filter(
            ({ orig, dest }) => orig !== first?.from || dest !== first.to,
        ),
        autoShapes: [],
    };
}

/** Draw the page under review, or the current position when there is none. */
function showPosition(board: BoardApi, chess: Chess, state: LessonState, page?: LessonPage) {
    const { lesson } = state;
    const position = page ? page.move : chess.currentMove();
    const fen = chess.fen(position);
    const isPreface = page ? !position && !!page.text : state.phase === 'intro';
    const drawable = isPreface ? prefaceDrawings(chess, lesson) : drawings(chess, lesson, position);
    if (!page && state.phase === 'turn' && state.moveShown) {
        drawable.autoShapes = [moveArrow(state.step.expected)];
    }
    board.set({
        fen,
        turnColor: fen.split(' ')[1] === 'b' ? 'black' : 'white',
        lastMove: position ? [position.from, position.to] : [],
        movable: page ? movableInReview(chess, state, page) : movable(chess, state),
        drawable,
    });
}

/**
 * The positions the student has passed, oldest first, without the current one. The preface counts
 * as passed while the first move is still to come.
 */
function passedPages(chess: Chess, state: LessonState): LessonPage[] {
    const { lesson } = state;
    const preface = readPreface(lesson);
    const first = lesson.leadIn ? null : lesson.start;
    const current = state.phase === 'complete' ? lastMove(chess) : chess.currentMove();
    if (state.phase === 'intro') return [];
    if (current === first) return first || !preface ? [] : [{ move: null, text: preface }];
    const pages: LessonPage[] = [];
    for (let move = current?.previous ?? null; ; move = move.previous) {
        pages.unshift({ move, text: move ? readMoveTexts(move).comment : preface });
        if (!move || move === first) return pages;
    }
}

function lastMove(chess: Chess): Move | null {
    return chess.history().at(-1) ?? null;
}

/** The position on the board before the student does anything. */
function seekOpening(chess: Chess, lesson: Lesson) {
    chess.seek(lesson.leadIn ? null : lesson.start);
}

/** Send an event to the player and move the game along with it. */
function playEvent(
    chess: Chess,
    state: LessonState,
    event: LessonEvent,
): LessonResult & { timer?: LessonTimer } {
    const result = reduceLesson(state, event);
    let timer: LessonTimer | undefined;
    if (result.state !== state) {
        if (event.type === 'move') chess.move(event.move);
        if (event.type === 'reset') seekOpening(chess, state.lesson);
    }
    for (const effect of result.effects) {
        if (effect.type === 'play') chess.seek(effect.move);
        if (effect.type === 'takeBack') chess.seek(chess.previousMove());
        if (effect.type === 'timer') timer = { ms: effect.ms, token: effect.token };
    }
    return { ...result, timer };
}

interface LessonTimer {
    ms: number;
    token: number;
}

/** Timer tokens change when the lesson is replayed, so save the step a timeout takes instead. */
function replayable(state: LessonState, event: LessonEvent): LessonEvent {
    if (event.type !== 'timeout') return event;
    return { type: state.phase === 'takingBack' ? 'retry' : 'next' };
}

interface OpenedLesson {
    revision: string;
    chess: Chess;
    lesson: Lesson;
    state: LessonState;
    page?: LessonPage;
    timer?: LessonTimer;
    events: LessonEvent[];
    /** The student chose Play again, so a saved completion must not replace this attempt. */
    replaying: boolean;
    stats: LessonStatsState;
}

/**
 * Resume the attempt saved in this tab. A completed lesson opens for review instead, on the page
 * the student last reviewed or the first one.
 */
function openLesson(
    { pgn, orientation, latestPgn }: StudyBoard,
    progressKey: string | undefined,
    isDone: boolean,
): OpenedLesson {
    const chess = new Chess({ pgn: latestPgn() });
    const lesson = readLesson(chess, { mode: 'lesson', side: orientation });
    const revision = lessonRevision(pgn, orientation, chess);
    const saved = progressKey ? loadLessonProgress(progressKey, revision) : undefined;
    const events = saved?.events ?? [];
    seekOpening(chess, lesson);
    let state = initialLessonState(lesson);
    let timer: LessonTimer | undefined;
    for (const event of events) {
        const result = playEvent(chess, state, event);
        state = result.state;
        timer = result.timer ?? timer;
    }
    const opened = {
        revision,
        chess,
        lesson,
        events,
        replaying: saved?.replaying ?? false,
        stats: saved?.stats ?? { asked: [] },
    };
    const savedPage = (pages: LessonPage[]) =>
        pages.find(({ move }) => (move?.ply ?? 0) === saved?.page);
    if (state.phase !== 'complete' && (opened.replaying || !isDone)) {
        return { ...opened, state, timer, page: savedPage(passedPages(chess, state)) };
    }
    const completed = completedLessonState(lesson);
    const pages = passedPages(chess, completed);
    const page = savedPage(pages) ?? pages.at(0);
    chess.seek(page ? page.move : lastMove(chess));
    return { ...opened, state: completed, page };
}

export function LessonBoard({
    board,
    panel,
    onComplete,
    isDone = false,
    progressKey,
    statsSource,
}: {
    board: StudyBoard;
    panel: (status: LessonControls & { kind: 'lesson' }) => ReactNode;
    onComplete: () => void;
    /** The member's saved progress includes this chapter, so it opens for review. */
    isDone?: boolean;
    /** Identifies the member, the course or task and the chapter. Omit it to save no attempt. */
    progressKey?: string;
    /** Omit this on personal boards to skip anonymous lesson reports. */
    statsSource?: LessonStatsSource;
}) {
    const [opened] = useState(() => ({
        ...openLesson(board, progressKey, isDone),
        progressKey,
    }));
    const { chess, lesson } = opened;
    const stats = useRef(opened.stats);
    const recordStats = useLessonStats(statsSource, stats);
    const [state, setState] = useState(opened.state);
    // Move and timer callbacks can arrive before React renders the next position.
    const current = useRef(state);
    const ground = useRef<BoardApi>(undefined);
    const frame = useRef<HTMLDivElement>(null);
    const [timer, setTimer] = useState(opened.timer);
    // Reviewing never reaches the player, so it cannot score a move or complete the lesson.
    const [page, setPage] = useState(opened.page);
    const reviewed = useRef(page);
    const events = useRef(opened.events);
    const completed = useRef(false);
    const replaying = useRef(opened.replaying);
    const complete = useRef(onComplete);
    useEffect(() => {
        complete.current = onComplete;
    }, [onComplete]);
    // Other modes and chapters unmount this board, and a reload drops it.
    useEffect(() => {
        if (!opened.progressKey) return;
        saveLessonProgress(opened.progressKey, {
            revision: opened.revision,
            events: events.current,
            page: page && (page.move?.ply ?? 0),
            replaying: replaying.current,
            stats: stats.current,
        });
    }, [opened, state, page]);
    const [initialized, setInitialized] = useState(false);
    // Board initialization clears automatic arrows, including those of a restored position.
    useEffect(() => {
        if (initialized && ground.current) showPosition(ground.current, chess, state, page);
    }, [initialized, chess, state, page]);

    const send = useCallback(
        (event: LessonEvent) => {
            const api = ground.current;
            if (!api) return;
            if (reviewed.current) {
                if (event.type === 'reset') {
                    api.cancelMove();
                    reviewed.current = undefined;
                    setPage(undefined);
                } else if (event.type !== 'hint') {
                    // The hint setting can still change during a review.
                    return;
                }
            }
            const previous = current.current;
            const result = playEvent(chess, previous, event);
            if (result.state !== previous) {
                current.current = result.state;
                setState(result.state);
                if (event.type === 'reset') {
                    replaying.current = true;
                    // Without a preface, Play again also starts the lesson.
                    events.current = result.state.phase === 'intro' ? [] : [{ type: 'start' }];
                } else {
                    events.current = [...events.current, replayable(previous, event)];
                }
            }
            if (result.timer) setTimer(result.timer);
            const finished = result.effects.some(({ type }) => type === 'complete');
            if (finished && !completed.current) {
                completed.current = true;
                complete.current();
            }
            // Restore the piece if the lesson ignored a move the board already played.
            if (result.state !== previous || event.type === 'move') {
                showPosition(api, chess, result.state, reviewed.current);
            }
            recordStats(previous, event, result);
        },
        [chess, recordStats],
    );

    // A review pauses the timer. The player ignores an outdated token.
    useEffect(() => {
        if (!timer || page) return;
        const { ms, token } = timer;
        const timeout = setTimeout(() => send({ type: 'timeout', token }), ms);
        return () => clearTimeout(timeout);
    }, [timer, page, send]);

    const review = useCallback(
        (target: LessonReviewTarget) => {
            const api = ground.current;
            if (!api) return;
            const { phase } = current.current;
            if (
                (target === 'previous' || target === 'first') &&
                (phase === 'wrong' || phase === 'takingBack')
            ) {
                // Going back from a wrong move returns to its question.
                send({ type: 'retry' });
                if (target === 'previous') return;
            }
            const pages = passedPages(chess, current.current);
            const shown = reviewed.current;
            const index = shown ? pages.findIndex(({ move }) => move === shown.move) : pages.length;
            const next = {
                first: 0,
                previous: Math.max(0, index - 1),
                next: index + 1,
                current: pages.length,
            }[target];
            const nextPage = pages[next] as LessonPage | undefined;
            if (nextPage?.move === shown?.move) return;
            // Drop a picked-up piece before the board changes.
            api.cancelMove();
            reviewed.current = nextPage;
            setPage(nextPage);
            if (phase === 'complete') {
                // The board reads this position to offer a promotion for the student's move.
                chess.seek(nextPage ? nextPage.move : lastMove(chess));
            }
            showPosition(api, chess, current.current, nextPage);
        },
        [chess, send],
    );

    const onInitialize = useCallback(
        (api: BoardApi) => {
            ground.current = api;
            setInitialized(true);
            api.set({
                orientation: board.orientation,
                premovable: { enabled: false },
                drawable: { enabled: false },
            });
            showPosition(api, chess, current.current, reviewed.current);
            // The player ignores this once the lesson is running.
            if (!readPreface(lesson)) send({ type: 'start' });
        },
        [board.orientation, chess, lesson, send],
    );

    const onMove = useCallback(
        (api: BoardApi, _chess: Chess, { orig, dest, promotion }: PrimitiveMove) => {
            // Chessground leaves focus on the last control. Move it to the board so Space
            // continues the lesson instead of activating that control.
            frame.current?.focus({ preventScroll: true });
            const move = { from: orig, to: dest, promotion };
            const page = reviewed.current;
            if (!page) {
                send({ type: 'move', move });
                return;
            }
            // Playing the next move turns the page. It is not an answer.
            const next = moveAfter(chess, page.move);
            if (current.current.phase === 'complete' && next && sameMove(move, next)) {
                review('next');
            } else {
                showPosition(api, chess, current.current, page);
            }
        },
        [chess, review, send],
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
            panel={panel({
                kind: 'lesson',
                state,
                send,
                page,
                hasPrevious: page
                    ? page.move !== passedPages(chess, state)[0]?.move
                    : passedPages(chess, state).length > 0,
                review,
            })}
        />
    );
}
