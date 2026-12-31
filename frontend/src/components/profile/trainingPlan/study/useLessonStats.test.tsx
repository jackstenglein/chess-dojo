import type { LessonReport, postLessonReport } from '@/api/lessonStatsApi';
import type { BoardApi, onInitializeFunc, onMoveFunc, PrimitiveMove } from '@/board/Board';
import { Chess } from '@jackstenglein/chess';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { ReactNode, StrictMode, useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    initialLessonState,
    LessonEvent,
    LessonState,
    readLesson,
    reduceLesson,
} from './courseEditor';
import { LessonBoard } from './LessonBoard';
import type { LessonStatsSource } from './lessonStats';
import { useLessonStats } from './useLessonStats';
import type { StudyBoard } from './useStudy';

const mocks = vi.hoisted(() => ({
    post: vi.fn<(url: string, report: LessonReport, options: unknown) => Promise<unknown>>(),
    play: (_orig: string, _dest: string): void => {
        throw new Error('The board did not mount');
    },
}));

vi.mock('@/api/axiosService', () => ({ axiosService: { post: mocks.post } }));
vi.mock('@/auth/Auth', () => ({ useAuth: () => ({ user: { username: 'student' } }) }));
vi.mock('@/board/pgn/PgnBoard', async () => {
    const { createContext } = await import('react');
    return {
        BlockBoardKeyboardShortcuts: 'blockBoardKeyboardShortcuts',
        ChessContext: createContext({}),
        useChess: () => ({}),
    };
});
// Report moves as the real board does, without drawing one.
vi.mock('@/board/Board', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/board/Board')>()),
    default: function BoardMock({
        onInitialize,
        onMove,
    }: {
        onInitialize: onInitializeFunc;
        onMove: onMoveFunc;
    }) {
        useEffect(() => {
            const board = { set: vi.fn(), cancelMove: vi.fn() } as unknown as BoardApi;
            const chess = new Chess();
            mocks.play = (orig, dest) => onMove(board, chess, { orig, dest } as PrimitiveMove);
            onInitialize(board, chess, { current: null });
        }, [onInitialize, onMove]);
        return null;
    },
}));
vi.mock('./PracticeLayout', () => ({
    PracticeLayout: ({ board, panel }: { board: ReactNode; panel: ReactNode }) => (
        <>
            {board}
            {panel}
        </>
    ),
}));

const SOURCE: LessonStatsSource = { course: { type: 'STUDY', id: 'morphy' }, item: 'm1/0' };
const SETTING = 'study.alwaysShowHints:student';

beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv('NEXT_PUBLIC_LESSON_STATS_ENABLED', 'true');
    mocks.post.mockReset().mockResolvedValue({ data: { recorded: true } });
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    localStorage.clear();
    sessionStorage.clear();
});

const answer = (move: string) => ({ move, kind: 'right' });

describe('useLessonStats', () => {
    const accepting = () => vi.fn<typeof postLessonReport>().mockResolvedValue(undefined);
    function mount(post = accepting()) {
        const pgn = '1. e4 {[%dojoHint Advance] Central.} e5 2. Nf3 *';
        const stats = { current: { asked: [] } };
        const rendered = renderHook(() => useLessonStats(SOURCE, stats, post), {
            wrapper: StrictMode,
        });
        let state: LessonState = initialLessonState(
            readLesson(new Chess({ pgn }), { mode: 'lesson', side: 'white' }),
        );
        const send = (event: LessonEvent) => {
            const result = reduceLesson(state, event);
            rendered.result.current(state, event, result);
            state = result.state;
        };
        send({ type: 'start' });
        return { ...rendered, post, send };
    }

    it('sends nothing about an open question when the student leaves', () => {
        const { post, unmount } = mount();
        window.dispatchEvent(new Event('pagehide'));
        unmount();
        vi.runAllTimers();
        expect(post).not.toHaveBeenCalled();
    });

    it("follows the reader's stored hint setting from the first turn", () => {
        localStorage.setItem(SETTING, 'false');
        const { post, send } = mount();
        send({ type: 'move', move: { from: 'e2', to: 'e4' } });
        expect(post.mock.lastCall?.[1].turn).toEqual({
            path: '',
            wrong: [],
            answer: answer('e2e4'),
        });
    });

    it.each(['rejects', 'throws'])('keeps the lesson running when a report %s', (failure) => {
        const post = accepting();
        if (failure === 'rejects') post.mockRejectedValue(new Error('offline'));
        else
            post.mockImplementation(() => {
                throw new Error('broken');
            });
        const { send } = mount(post);
        expect(() => send({ type: 'move', move: { from: 'e2', to: 'e4' } })).not.toThrow();
        expect(post).toHaveBeenCalledTimes(1);
    });

    it.each(['', 'false'])('sends nothing while the flag is "%s"', (flag) => {
        vi.stubEnv('NEXT_PUBLIC_LESSON_STATS_ENABLED', flag);
        const { post, send } = mount();
        send({ type: 'move', move: { from: 'e2', to: 'e4' } });
        expect(post).not.toHaveBeenCalled();
    });

    it('sends nothing without a course item', () => {
        const post = accepting();
        const stats = { current: { asked: [] } };
        const { result } = renderHook(() => useLessonStats(undefined, stats, post));
        const lesson = readLesson(new Chess({ pgn: '1. e4 *' }), { mode: 'lesson', side: 'white' });
        const { state } = reduceLesson(initialLessonState(lesson), { type: 'start' });
        const event: LessonEvent = { type: 'move', move: { from: 'e2', to: 'e4' } };
        result.current(state, event, reduceLesson(state, event));
        expect(post).not.toHaveBeenCalled();
    });
});

describe('LessonBoard', () => {
    function mount(statsSource?: LessonStatsSource) {
        const pgn = '1. e4 (1. d4 {Try the other pawn.}) e5 2. Nf3 *';
        const board: StudyBoard = {
            key: 'k1:lesson',
            pgn,
            latestPgn: () => pgn,
            mode: { kind: 'lesson' },
            chapterMode: 'lesson',
            orientation: 'white',
            context: {},
            disableExport: true,
        };
        const onComplete = vi.fn();
        const inLesson = (
            <StrictMode>
                <LessonBoard
                    board={board}
                    progressKey='student k1'
                    onComplete={onComplete}
                    statsSource={statsSource}
                    panel={({ state, send, review }) => (
                        <>
                            <button
                                data-phase={state.phase}
                                onClick={() => send({ type: 'retry' })}
                            >
                                Try again
                            </button>
                            <button onClick={() => review('first')}>First</button>
                            <button onClick={() => review('next')}>Next</button>
                        </>
                    )}
                />
            </StrictMode>
        );
        const rendered = render(inLesson);
        const visitRead = () => {
            rendered.rerender(<StrictMode />);
            act(() => {
                vi.advanceTimersByTime(1000);
            });
            rendered.rerender(inLesson);
        };
        return { ...rendered, onComplete, visitRead };
    }
    const move = (orig: string, dest: string) => act(() => mocks.play(orig, dest));
    const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
    const phase = () => screen.getByRole('button', { name: 'Try again' }).dataset.phase;
    /** Play the lesson with one wrong move and some moves the player ignores. */
    function playThrough() {
        move('d2', 'd4');
        move('c2', 'c4');
        click('Try again');
        move('e2', 'e4');
        move('g1', 'f3');
        act(() => {
            vi.advanceTimersByTime(300);
        });
        move('g1', 'f3');
    }

    it('reports each question once from the moves the player judged', () => {
        const { onComplete, unmount } = mount(SOURCE);
        playThrough();
        unmount();
        vi.runAllTimers();
        expect(onComplete).toHaveBeenCalledTimes(1);
        expect(mocks.post.mock.calls.map(([url, body]) => [url, body])).toEqual(
            [
                { turn: { path: '', wrong: ['d2d4'], answer: answer('e2e4') } },
                {
                    turn: { path: 'e2e4 e7e5', wrong: [], answer: answer('g1f3') },
                    completed: true,
                },
            ].map((report) => [
                '/courses/STUDY/morphy/lesson-stats',
                { id: expect.any(String) as string, item: 'm1/0', ...report },
            ]),
        );
    });

    it('reports the same answers when the student reviews earlier positions', () => {
        const { onComplete, unmount } = mount(SOURCE);
        const reviewAll = () => {
            click('First');
            move('d2', 'd4');
            for (let ply = 0; ply < 4; ply++) click('Next');
        };
        move('d2', 'd4');
        // There is nothing before the first question, so this only takes the move back.
        click('First');
        move('e2', 'e4');
        reviewAll();
        act(() => {
            vi.advanceTimersByTime(300);
        });
        reviewAll();
        move('g1', 'f3');
        reviewAll();
        unmount();
        vi.runAllTimers();
        expect(onComplete).toHaveBeenCalledTimes(1);
        expect(mocks.post.mock.calls.map(([, body]) => body as unknown)).toEqual([
            expect.objectContaining({
                turn: { path: '', wrong: ['d2d4'], answer: answer('e2e4') },
            }),
            expect.objectContaining({
                turn: { path: 'e2e4 e7e5', wrong: [], answer: answer('g1f3') },
                completed: true,
            }),
        ]);
    });

    it('reports the same answers when the student uses another mode during the lesson', () => {
        const { onComplete, unmount, visitRead } = mount(SOURCE);
        visitRead();
        move('d2', 'd4');
        visitRead();
        expect(phase()).toBe('wrong');
        click('Try again');
        move('e2', 'e4');
        visitRead();
        expect(phase()).toBe('waiting');
        act(() => {
            vi.advanceTimersByTime(300);
        });
        expect(phase()).toBe('turn');
        visitRead();
        move('g1', 'f3');
        visitRead();
        expect(phase()).toBe('complete');
        unmount();
        vi.runAllTimers();
        expect(onComplete).toHaveBeenCalledTimes(1);
        expect(mocks.post.mock.calls.map(([, body]) => body as unknown)).toEqual([
            expect.objectContaining({
                turn: { path: '', wrong: ['d2d4'], answer: answer('e2e4') },
            }),
            expect.objectContaining({
                turn: { path: 'e2e4 e7e5', wrong: [], answer: answer('g1f3') },
                completed: true,
            }),
        ]);
    });

    it('completes the lesson when reports fail', () => {
        mocks.post.mockRejectedValue(new Error('offline'));
        const { onComplete } = mount(SOURCE);
        playThrough();
        expect(mocks.post).toHaveBeenCalledTimes(2);
        expect(phase()).toBe('complete');
        expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it('plays a personal board without reports', () => {
        const { onComplete } = mount();
        playThrough();
        expect(onComplete).toHaveBeenCalledTimes(1);
        expect(mocks.post).not.toHaveBeenCalled();
    });
});
