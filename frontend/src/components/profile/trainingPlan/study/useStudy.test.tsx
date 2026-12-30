import { UpdateUserProgressRequest, UpdateUserTimelineRequest } from '@/api/userApi';
import { BoardApi } from '@/board/Board';
import { Clock, clockFrom, isExpired, toUserFields } from '@/components/timer/clock';
import { TimerControls, TimerControlsContext } from '@/components/timer/TimerContext';
import { Course, CourseModule, CourseModuleType, CourseType } from '@/database/course';
import { Game } from '@/database/game';
import {
    CustomTask,
    Requirement,
    RequirementCategory,
    RequirementProgress,
    RequirementStatus,
    ScoreboardDisplay,
} from '@/database/requirement';
import { TimelineEntry } from '@/database/timeline';
import { Chess } from '@jackstenglein/chess';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { DateTime, Settings } from 'luxon';
import { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { itemsOf } from './book';
import { courseStore, readCourse } from './courseEditor';
import { resetCourseStore } from './testCourseStore';
import { StudyReady, StudySource, useStudy } from './useStudy';

const PGN_A = '[Event "A"]\n[White "Keres"]\n[Black "Smyslov"]\n[Result "*"]\n\n1. d4 d5 *';
const PGN_B = '[Event "B"]\n[White "Tal"]\n[Black "Botvinnik"]\n[Result "*"]\n\n1. d4 d5 *';
const KEY_A = 'course:STUDY/study-1/m1/0';
const KEY_B = 'course:STUDY/study-1/m2/0';
const NOW_ISO = '2026-10-24T18:00:00.000Z';
const NOW = DateTime.fromISO(NOW_ISO, { zone: 'utc' });
const NOW_MS = NOW.toMillis();
const running = (taskId: string, base: number, since = NOW_MS): Clock => ({
    kind: 'running',
    taskId,
    base,
    since,
});
const paused = (taskId: string, seconds: number): Clock => ({ kind: 'paused', taskId, seconds });
const studied = (key: string) => ({ key, name: key, minutes: 0, at: NOW_ISO });

const course = {
    type: CourseType.Study,
    id: 'study-1',
    name: 'Master Games',
    allowExport: false,
    chapters: [
        { name: 'Keres vs Smyslov', modules: [pgnModule('m1', PGN_A)] },
        { name: 'Tal vs Botvinnik', modules: [pgnModule('m2', PGN_B)] },
    ],
} as unknown as Course;

function pgnModule(id: string, pgn: string): CourseModule {
    return {
        id,
        name: '',
        type: CourseModuleType.PgnViewer,
        description: '',
        postscript: '',
        videoUrls: [],
        pgns: [pgn],
        coach: '',
        positions: [],
        boardOrientation: 'white',
    };
}

const task = {
    id: 'task-1',
    status: RequirementStatus.Active,
    category: RequirementCategory.Middlegames,
    name: 'Study Master Games',
    description: '',
    freeDescription: '',
    counts: { '1500-1600': 45 },
    startCount: 0,
    numberOfCohorts: 1,
    unitScore: 1,
    unitScoreOverride: {},
    totalScore: 0,
    videoUrls: [],
    positions: [],
    scoreboardDisplay: ScoreboardDisplay.ProgressBar,
    progressBarSuffix: 'Games',
    updatedAt: '',
    sortPriority: '1',
    expirationDays: -1,
    isFree: false,
    blockers: [],
    atomic: false,
    expectedMinutes: 0,
    material: [{ kind: 'COURSE', courseType: 'STUDY', courseId: 'study-1' }],
} as Requirement;

/** The two-part Polgar workbook starts at 6. Cohorts share progress but have different targets. */
const polgar = {
    ...task,
    id: 'polgar',
    name: 'Solve Polgar M2s through Problem {{count}}',
    counts: { '1000-1100': 8, '1500-1600': 12, '2400+': 20 },
    startCount: 6,
    progressBarSuffix: 'Exercises',
    material: [
        { kind: 'COURSE', courseType: 'STUDY', courseId: 'p1' },
        { kind: 'COURSE', courseType: 'STUDY', courseId: 'p2' },
    ],
} as Requirement;

function problems(courseId: string, from: number, to: number): Course {
    const modules = Array.from({ length: to - from + 1 }, (_, i) => ({
        ...pgnModule(`${courseId}-m${i}`, `[Event "Problem ${from + i}"]\n\n1. e4 *`),
        name: `Problem ${from + i}`,
    }));
    return {
        type: CourseType.Study,
        id: courseId,
        name: `Polgar ${from}-${to}`,
        allowExport: false,
        chapters: [{ name: `Problems ${from}-${to}`, modules }],
    } as unknown as Course;
}
/** Silman Part 2 tracks pages across chapters with a starting count of 30. */
const silman = {
    ...task,
    id: 'silman',
    name: 'Read Silman Endgame, Part 2',
    counts: { '1500-1600': 54 },
    startCount: 30,
    progressBarSuffix: 'Pages',
} as Requirement;
/** Silman Part 1 has a single target of 30 pages and no starting offset. */
const silmanPart1 = {
    ...task,
    id: 'silman1',
    name: 'Read Silman Endgame, Part 1',
    counts: { '1500-1600': 30 },
    progressBarSuffix: ' Pages',
} as Requirement;

const minuteGoal = {
    ...task,
    id: 'minutes',
    counts: { '1500-1600': 45, '1600-1700': 60 },
    scoreboardDisplay: ScoreboardDisplay.Minutes,
    progressBarSuffix: 'Minutes',
};

const yearly = {
    ...task,
    id: 'yearly',
    scoreboardDisplay: ScoreboardDisplay.Yearly,
    progressBarSuffix: '',
};

/** A set read from a folder of the member's own games. */
const folderTask = {
    ...task,
    id: 'folder-task',
    material: [{ kind: 'DIRECTORY', owner: 'student', directoryId: 'folder-1' }],
} as Requirement;

const part1 = problems('p1', 7, 14);
const part2 = problems('p2', 15, 20);
const POLGAR_SOURCE: StudySource = { kind: 'task', taskId: 'polgar' };

function copyOf(id: string, key: string, pgn: string, headers: Record<string, string> = {}): Game {
    return {
        cohort: '1500-1600',
        id,
        owner: 'student',
        pgn,
        orientation: 'white',
        updatedAt: `${id}-v1`,
        headers: {
            White: 'Keres',
            Black: 'Smyslov',
            Date: '',
            Site: '',
            Result: '*',
            StudyItem: key,
            StudyExport: 'false',
            ...headers,
        },
    } as unknown as Game;
}

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

const mocks = vi.hoisted(() => ({
    api: {
        getUser: vi.fn(),
        getCourse: vi.fn(),
        getDirectory: vi.fn(),
        listGamesByOwner: vi.fn(),
        listUserTimeline: vi.fn(),
        getNewsfeedItem: vi.fn(),
        getGame: vi.fn(),
        createGame: vi.fn(),
        updateGame: vi.fn(),
        updateUserProgress: vi.fn(),
        updateUserTimeline: vi.fn(),
    },
    updateSearchParams: vi.fn(),
    updateUser: vi.fn(),
    trackEvent: vi.fn(),
    user: {
        username: 'student',
        isAdmin: false,
        dojoCohort: '1500-1600',
        progress: {},
        customTasks: [] as CustomTask[],
        timerTaskId: '',
        timerSeconds: 0,
        timerStartedAt: '',
    },
    // Recreate the API object on each render to simulate user updates.
    freshApi: false,
}));

vi.mock('./courseEditor', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    courseStore: (await import('./testCourseStore')).testCourseStore,
}));
vi.mock('@/api/Api', () => ({ useApi: () => (mocks.freshApi ? { ...mocks.api } : mocks.api) }));
vi.mock('@/analytics/events', () => ({
    EventType: { UpdateProgress: 'update_progress' },
    trackEvent: mocks.trackEvent,
}));
vi.mock('@/auth/Auth', () => ({
    AuthStatus: { Loading: 'Loading', Authenticated: 'Authenticated' },
    useAuth: () => ({
        status: 'Authenticated',
        user: mocks.user,
        updateUser: mocks.updateUser,
    }),
}));
vi.mock('@/api/cache/requirements', () => ({
    useRequirements: () => ({
        requirements: [task, polgar, silman, silmanPart1, folderTask, yearly, minuteGoal],
        request: { isSent: () => true, isLoading: () => false },
    }),
}));
vi.mock('@/hooks/useNextSearchParams', () => ({
    useNextSearchParams: () => ({
        searchParams: new URLSearchParams(),
        updateSearchParams: mocks.updateSearchParams,
    }),
}));

/** The timer controls read and write the mock user record. */
const setClock = vi.fn((next: Clock) => {
    mocks.user = { ...mocks.user, ...toUserFields(next) };
    return Promise.resolve();
});
const timer = {
    get clock() {
        return clockFrom(mocks.user);
    },
    get isRunning() {
        const clock = clockFrom(mocks.user);
        return clock.kind === 'running' && !isExpired(clock, Date.now());
    },
    isPaused: false,
    task: undefined,
    onStart: vi.fn(),
    onPause: vi.fn(),
    onClear: vi.fn(),
    setClock,
    getClock: () => clockFrom(mocks.user),
    reconcile: () => Promise.resolve(clockFrom(mocks.user)),
} as unknown as TimerControls;

const wrapper = ({ children }: { children: ReactNode }) => (
    <TimerControlsContext.Provider value={timer}>{children}</TimerControlsContext.Provider>
);

const TASK_SOURCE: StudySource = { kind: 'task', taskId: 'task-1' };
const COURSE_SOURCE: StudySource = { kind: 'course', courseType: 'STUDY', courseId: 'study-1' };

function renderStudy(
    urlKey: string | null = null,
    source: Parameters<typeof useStudy>[0] = TASK_SOURCE,
) {
    return renderHook(() => useStudy(source, urlKey), { wrapper });
}

async function ready(
    urlKey: string | null = null,
    source: Parameters<typeof useStudy>[0] = TASK_SOURCE,
) {
    const rendered = renderStudy(urlKey, source);
    await waitFor(() => expect(rendered.result.current.status).toBe('ready'));
    const study = () => {
        const s = rendered.result.current;
        if (s.status !== 'ready') throw new Error(`status ${s.status}`);
        return s;
    };
    act(() => study().setStudyBoardMounted(true));
    return { ...rendered, study };
}

/** Connects a Chess instance to the hook as PgnBoard does in onInitialize. */
function attachBoard(study: ReturnType<typeof useStudy>, pgn: string): Chess {
    if (study.status !== 'ready') throw new Error('not ready');
    const chess = new Chess({ pgn });
    study.onBoardInitialize({} as BoardApi, chess);
    return chess;
}

beforeEach(() => {
    resetCourseStore();
    for (const fn of Object.values(mocks.api)) fn.mockReset();
    mocks.updateSearchParams.mockReset();
    mocks.updateUser.mockReset();
    mocks.trackEvent.mockReset();
    mocks.user = {
        username: 'student',
        isAdmin: false,
        dojoCohort: '1500-1600',
        progress: {},
        customTasks: [],
        timerTaskId: '',
        timerSeconds: 0,
        timerStartedAt: '',
    };
    mocks.api.getUser.mockResolvedValue({ data: mocks.user });
    mocks.api.getCourse.mockImplementation((_type: string, id: string) =>
        Promise.resolve({
            data: {
                course: id === 'p1' ? part1 : id === 'p2' ? part2 : course,
                isBlocked: false,
            },
        }),
    );
    mocks.api.listGamesByOwner.mockResolvedValue({ data: { games: [] } });
    mocks.api.listUserTimeline.mockResolvedValue({ entries: [], lastEvaluatedKey: '' });
    mocks.api.updateUserTimeline.mockResolvedValue({ data: mocks.user });
    (timer.onStart as ReturnType<typeof vi.fn>).mockReset();
    (timer.onClear as ReturnType<typeof vi.fn>).mockReset();
    setClock.mockClear();
    mocks.freshApi = false;
    // Set the same time for Date.now() and Luxon.
    vi.setSystemTime(NOW_MS);
    Settings.now = () => NOW_MS;
    Settings.defaultZone = 'utc';
});

afterEach(async () => {
    cleanup();
    // Wait for the delayed pause that a Strict Mode remount would cancel.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    vi.restoreAllMocks();
    vi.useRealTimers();
    Settings.now = () => Date.now();
    Settings.defaultZone = 'system';
});

describe('useStudy: book, current item and done marks', () => {
    it.each([TASK_SOURCE, COURSE_SOURCE])(
        'previews the original $kind chapters without starting a timer or saving a copy',
        async (source) => {
            mocks.api.listGamesByOwner.mockResolvedValue({
                data: { games: [copyOf('my-copy', KEY_A, '1. e4 *')] },
            });
            mocks.user.progress = { [task.id]: { counts: { '1500-1600': 1 } } };
            const { study } = await ready(null, { ...source, preview: true });
            expect(study().session).toBeUndefined();
            expect(study().current.key).toBe(KEY_A);
            expect(study().board?.pgn).toBe(PGN_A);
            expect(study().workedOn.size).toBe(0);
            const chess = attachBoard(study(), PGN_A);
            act(() => {
                chess.move('c4');
            });
            expect(study().pendingEdits).toBe(false);
            act(() => {
                study().select(study().book.chapters[1].items[0]);
            });
            expect(study().board?.pgn).toBe(PGN_B);
            expect(mocks.api.listGamesByOwner).not.toHaveBeenCalled();
            expect(mocks.api.listUserTimeline).not.toHaveBeenCalled();
            expect(mocks.api.createGame).not.toHaveBeenCalled();
            expect(mocks.api.updateGame).not.toHaveBeenCalled();
            expect(setClock).not.toHaveBeenCalled();
        },
    );

    it('opens Contents on the requested working copy without fetching a game or starting a clock', async () => {
        const copy = copyOf('copy-b', KEY_B, PGN_B);
        mocks.api.listGamesByOwner.mockResolvedValue({ data: { games: [copy] } });
        mocks.api.getGame.mockRejectedValue(new Error('Game offline'));
        const view = renderHook(() => useStudy(TASK_SOURCE, KEY_B, false, 'contents'), { wrapper });
        await waitFor(() => expect(view.result.current.status).toBe('ready'));
        const study = view.result.current as StudyReady;
        expect(study.current.key).toBe(KEY_B);
        expect(study.workedOn.has(KEY_B)).toBe(true);
        expect(study.courses[0].name).toBe(course.name);
        expect(study.book.title).toBe(task.name);
        expect(mocks.api.getGame).not.toHaveBeenCalled();
        expect(setClock).not.toHaveBeenCalled();
    });

    it('keeps every stored part in order even when one is empty', async () => {
        mocks.api.getCourse.mockImplementation((_type: string, id: string) =>
            Promise.resolve({
                data: {
                    course:
                        id === 'p1'
                            ? { ...part1, owner: 'coach', chapters: [] }
                            : { ...part2, owner: 'staff' },
                },
            }),
        );
        const { study } = await ready(null, POLGAR_SOURCE);
        expect(study().courses).toMatchObject([
            { type: CourseType.Study, id: 'p1', owner: 'coach', name: part1.name },
            { type: CourseType.Study, id: 'p2', owner: 'staff', name: part2.name },
        ]);
        expect(study().book.chapters[0]?.course?.id).toBe('p2');
    });

    it('reports the most recent saved study activity for this task and cohort', async () => {
        const from = (cohort: string, at: string) => ({
            requirementId: 'task-1',
            cohort,
            createdAt: '2026-10-20T08:00:00Z',
            studyInfo: { items: [{ ...studied(KEY_A), at }] },
        });
        mocks.api.listUserTimeline.mockResolvedValue({
            entries: [
                from('1500-1600', '2026-10-22T10:00:00Z'),
                from('1000-1100', '2026-10-24T10:00:00Z'),
                from('1500-1600', '2026-10-21T10:00:00Z'),
            ],
            lastEvaluatedKey: '',
        });
        const { study } = await ready();
        expect(study().session?.lastStudy).toEqual({ at: '2026-10-22T10:00:00Z', itemKey: KEY_A });
    });

    it('keeps a time-only return separate from an earlier marked chapter', async () => {
        mocks.api.listUserTimeline.mockResolvedValue({
            entries: [
                {
                    requirementId: 'task-1',
                    cohort: '1500-1600',
                    studyInfo: { items: [{ ...studied(KEY_A), at: '2026-10-21T08:00:00Z' }] },
                },
                {
                    requirementId: 'task-1',
                    cohort: '1500-1600',
                    date: '2026-10-22T12:00:00Z',
                    minutesSpent: 30,
                },
            ],
            lastEvaluatedKey: '',
        });
        const { study } = await ready();
        expect(study().session?.lastStudy).toEqual({ at: '2026-10-22T12:00:00Z' });
    });

    it('suggests the fourth unmarked game when the first three have saved copies', async () => {
        const games = problems('study-1', 1, 10);
        mocks.api.getCourse.mockResolvedValue({ data: { course: games, isBlocked: false } });
        const keys = readCourse(games).sections[0].items.map((item) => item.key);
        mocks.api.listGamesByOwner.mockResolvedValue({
            data: { games: keys.slice(0, 3).map((key, i) => copyOf(`copy-${i}`, key, PGN_A)) },
        });
        const { study } = await ready();
        expect([...study().workedOn]).toEqual(keys.slice(0, 3));
        expect(study().session?.done.size).toBe(0);
        expect(study().session?.currentCount).toBe(0);
        expect(study().current.key).toBe(keys[3]);
    });

    it('opens on the URL item when it exists', async () => {
        const { study } = await ready(KEY_B);
        expect(study().current.key).toBe(KEY_B);
        expect(study().book.chapters).toHaveLength(2);
    });

    it('opens on the first item without a working copy otherwise', async () => {
        const copy = copyOf('copy-a', KEY_A, PGN_A);
        mocks.api.listGamesByOwner.mockResolvedValue({ data: { games: [copy] } });
        const { study } = await ready();
        expect(study().current.key).toBe(KEY_B);
    });

    it('opens on the first item not yet marked done', async () => {
        const entry = {
            requirementId: 'task-1',
            studyInfo: { items: [studied(KEY_A)] },
        } as TimelineEntry;
        mocks.api.listUserTimeline.mockResolvedValue({ entries: [entry], lastEvaluatedKey: '' });
        const { study } = await ready();
        expect(study().current.key).toBe(KEY_B);
    });

    it('still opens when the timeline cannot be read', async () => {
        mocks.api.listUserTimeline.mockRejectedValue(new Error('offline'));
        const { study } = await ready();
        expect(study().current.key).toBe(KEY_A);
        expect(study().session?.historyStatus).toBe('failed');
    });

    it('pauses the timer in the chapter editor and resumes it on return to the board', async () => {
        const view = renderStudy();
        await waitFor(() => expect(view.result.current.status).toBe('ready'));
        const study = view.result.current as StudyReady;
        // An author can enter the editor directly, before any study board has mounted.
        expect(setClock).not.toHaveBeenCalled();
        act(() => study.setStudyBoardMounted(true));
        expect(clockFrom(mocks.user)).toEqual(running('task-1', 0));
        vi.setSystemTime(NOW_MS + 95_000);
        view.rerender();
        act(() => study.setStudyBoardMounted(false));
        await waitFor(() => expect(clockFrom(mocks.user)).toEqual(paused('task-1', 95)));
        const writes = setClock.mock.calls.length;
        const afterEditing = NOW_MS + 95_000 + 3_600_000;
        vi.setSystemTime(afterEditing);
        act(() => {
            window.dispatchEvent(new Event('pageshow'));
        });
        expect(setClock).toHaveBeenCalledTimes(writes);
        expect(mocks.api.updateUserProgress).not.toHaveBeenCalled();
        act(() => study.setStudyBoardMounted(true));
        expect(clockFrom(mocks.user)).toEqual(running('task-1', 95, afterEditing));
    });

    it('starts an idle timer once for the current task', async () => {
        const { study, rerender } = await ready();
        rerender();
        expect(setClock.mock.calls).toEqual([[running('task-1', 0)]]);
        expect(study().session?.timer).toEqual({ kind: 'attached', pausedBy: 'nobody' });
    });

    it("resumes only the current task's paused timer", async () => {
        mocks.user = { ...mocks.user, ...toUserFields(paused('polgar', 1500)) };
        const other = await ready();
        expect(other.study().session?.timer).toEqual({ kind: 'foreign' });
        other.unmount();
        expect(setClock).not.toHaveBeenCalled();
        expect(clockFrom(mocks.user)).toEqual(paused('polgar', 1500));

        mocks.user = { ...mocks.user, timerTaskId: 'task-1' };
        await ready();
        expect(setClock.mock.calls).toEqual([[running('task-1', 1500)]]);
    });

    it('keeps the book and board when the API object changes', async () => {
        mocks.freshApi = true;
        const { study, rerender } = await ready(KEY_A);
        await waitFor(() => expect(study().board).toBeDefined());
        rerender();
        rerender();
        expect(study().status).toBe('ready');
        expect(study().board).toBeDefined();
        expect(mocks.api.getCourse).toHaveBeenCalledTimes(1);
        expect(mocks.api.listGamesByOwner).toHaveBeenCalledTimes(1);
        expect(mocks.api.listUserTimeline).toHaveBeenCalledTimes(1);
    });

    it('follows the URL to another item, unless edits are pending', async () => {
        const rendered = renderHook(
            ({ key }: { key: string | null }) => useStudy(TASK_SOURCE, key),
            {
                wrapper,
                initialProps: { key: KEY_A },
            },
        );
        const study = () => {
            const s = rendered.result.current;
            if (s.status !== 'ready') throw new Error(`status ${s.status}`);
            return s;
        };
        await waitFor(() => expect(rendered.result.current.status).toBe('ready'));
        expect(study().current.key).toBe(KEY_A);

        rendered.rerender({ key: KEY_B });
        await waitFor(() => expect(study().current.key).toBe(KEY_B));
        expect(mocks.updateSearchParams).not.toHaveBeenCalled();

        mocks.api.createGame.mockRejectedValue(new Error('boom'));
        await waitFor(() => expect(study().board).toBeDefined());
        const chess = attachBoard(study(), PGN_B);
        act(() => {
            chess.move('e4');
        });
        await waitFor(() => expect(study().pendingEdits).toBe(true));
        rendered.rerender({ key: KEY_A });
        expect(study().current.key).toBe(KEY_B);
    });

    it('restores the initial item when Back returns to the URL without one', async () => {
        const rendered = renderHook(
            ({ key }: { key: string | null }) => useStudy(TASK_SOURCE, key),
            {
                wrapper,
                initialProps: { key: null as string | null },
            },
        );
        const study = () => {
            const s = rendered.result.current;
            if (s.status !== 'ready') throw new Error(`status ${s.status}`);
            return s;
        };
        await waitFor(() => expect(rendered.result.current.status).toBe('ready'));
        expect(study().current.key).toBe(KEY_A);
        const itemB = itemsOf(study().book).find((item) => item.key === KEY_B);
        if (!itemB) throw new Error('item B missing');
        act(() => {
            expect(study().select(itemB)).toBe(true);
        });
        rendered.rerender({ key: KEY_B });
        expect(study().current.key).toBe(KEY_B);

        rendered.rerender({ key: null });
        await waitFor(() => expect(study().current.key).toBe(KEY_A));
    });

    it('combines completed items from multiple timeline pages and a new entry', async () => {
        const entry = (key: string, requirementId = 'task-1') =>
            ({ requirementId, studyInfo: { items: [studied(key)] } }) as TimelineEntry;
        mocks.api.listUserTimeline.mockImplementation((_owner: string, startKey?: string) =>
            Promise.resolve(
                startKey === 'page-2'
                    ? { entries: [entry(KEY_B, 'other')], lastEvaluatedKey: '' }
                    : { entries: [entry(KEY_A)], lastEvaluatedKey: 'page-2' },
            ),
        );
        mocks.api.updateUserProgress.mockResolvedValue({
            data: { user: mocks.user, timelineEntry: { id: 'e', requirementId: 'task-1' } },
        });
        const { study } = await ready();
        await waitFor(() => expect(study().session?.historyStatus).toBe('complete'));
        expect([...(study().session?.done ?? [])]).toEqual([KEY_A]);

        await act(() => study().session?.markItemDone(study().book.chapters[1].items[0]));
        expect([...(study().session?.done ?? [])].sort()).toEqual([KEY_A, KEY_B]);
    });

    it('carries the task, its cohort and counts in the session', async () => {
        const { study } = await ready();
        expect(study().session).toMatchObject({
            task: { id: 'task-1' },
            cohort: '1500-1600',
            currentCount: 0,
            totalCount: 45,
        });
    });
});

describe('useStudy: browsing a course without a task', () => {
    it('opens the course with no session, no timeline load and no timer', async () => {
        const { study } = await ready(KEY_A, COURSE_SOURCE);
        expect(study().session).toBeUndefined();
        expect(study().book.chapters).toHaveLength(2);
        expect(study().current.key).toBe(KEY_A);
        expect(mocks.api.getCourse).toHaveBeenCalledWith('STUDY', 'study-1');
        expect(mocks.api.listUserTimeline).not.toHaveBeenCalled();
        expect(setClock).not.toHaveBeenCalled();
    });

    it('still finds the working copies', async () => {
        const copy = copyOf('copy-a', KEY_A, PGN_A);
        mocks.api.listGamesByOwner.mockResolvedValue({ data: { games: [copy] } });
        mocks.api.getGame.mockResolvedValue({ data: copy });
        const { study } = await ready(null, COURSE_SOURCE);
        expect(study().current.key).toBe(KEY_B);
        expect(study().workedOn.has(KEY_A)).toBe(true);
    });

    it('reports a course the member cannot open as blocked', async () => {
        mocks.api.getCourse.mockResolvedValue({ data: { course, isBlocked: true } });
        const rendered = renderStudy(null, COURSE_SOURCE);
        await waitFor(() => expect(rendered.result.current.status).toBe('blocked'));
        expect(rendered.result.current).toMatchObject({ course: { id: 'study-1' } });
        expect((rendered.result.current as { task?: unknown }).task).toBeUndefined();
    });

    it('creates the working copy from the first edit while browsing', async () => {
        mocks.api.createGame.mockResolvedValue({ data: copyOf('copy-a', KEY_A, PGN_A) });
        mocks.api.updateGame.mockImplementation(
            (_c: string, id: string, req: { pgnText: string }) =>
                Promise.resolve({ data: copyOf(id, KEY_A, req.pgnText) }),
        );
        const { study } = await ready(KEY_A, COURSE_SOURCE);
        await waitFor(() => expect(study().board).toBeDefined());
        const chess = attachBoard(study(), PGN_A);
        act(() => {
            chess.move('e4');
        });
        await waitFor(() => expect(study().board?.context.game).toBeDefined());
        expect(mocks.api.createGame).toHaveBeenCalledTimes(1);
        expect(study().workedOn.has(KEY_A)).toBe(true);
    });
});

describe('useStudy: the board for the current item', () => {
    it('hides the unsaved game warning for a canonical game without a copy', async () => {
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board).toBeDefined());
        expect(study().board).toMatchObject({
            key: `${KEY_A}:read`,
            pgn: PGN_A,
            mode: { kind: 'read' },
            disableExport: true,
            context: { isOwner: true, unsaved: true, silentUnsaved: true },
        });
        expect(study().board?.context.game).toBeUndefined();
    });

    it('lets the board save an existing copy without creating another', async () => {
        const copy = copyOf('copy-a', KEY_A, PGN_A);
        mocks.api.listGamesByOwner.mockResolvedValue({ data: { games: [copy] } });
        mocks.api.getGame.mockResolvedValue({ data: copy });
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board?.context.game).toBeDefined());
        const chess = attachBoard(study(), PGN_A);
        act(() => {
            chess.move('e4');
        });
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(mocks.api.createGame).not.toHaveBeenCalled();
        expect(study().pendingEdits).toBe(false);
        expect(study().board?.context.game?.id).toBe('copy-a');
        expect(study().board?.disableExport).toBe(true);
    });

    it.each([
        { owner: 'student', isAdmin: false },
        { owner: 'author', isAdmin: true },
    ])(
        'allows the course author and admins to export a restricted course (%o)',
        async ({ owner, isAdmin }) => {
            mocks.user.isAdmin = isAdmin;
            mocks.api.getCourse.mockResolvedValue({ data: { course: { ...course, owner } } });
            const { study } = await ready(KEY_A);
            await waitFor(() => expect(study().board?.disableExport).toBe(false));
        },
    );

    it("saves the student export restriction on the author's annotation copy", async () => {
        mocks.api.getCourse.mockResolvedValue({
            data: { course: { ...course, owner: 'student' } },
        });
        mocks.api.createGame.mockResolvedValue({ data: copyOf('copy-a', KEY_A, PGN_A) });
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board?.disableExport).toBe(false));
        const chess = attachBoard(study(), PGN_A);
        act(() => {
            chess.move('e4');
        });
        await waitFor(() => expect(mocks.api.createGame).toHaveBeenCalledTimes(1));
        const [request] = mocks.api.createGame.mock.calls[0] as [{ pgnText: string }];
        expect(request.pgnText).toContain('[StudyExport "false"]');
    });

    it.each([true, false])(
        'uses the current course export permission (%s) over an old working-copy stamp',
        async (allowExport) => {
            mocks.api.getCourse.mockResolvedValue({ data: { course: { ...course, allowExport } } });
            const copy = copyOf('copy-a', KEY_A, PGN_A, { StudyExport: String(!allowExport) });
            mocks.api.listGamesByOwner.mockResolvedValue({ data: { games: [copy] } });
            mocks.api.getGame.mockResolvedValue({ data: copy });
            const { study } = await ready(KEY_A);
            await waitFor(() => expect(study().board?.context.game).toBeDefined());
            expect(study().board?.disableExport).toBe(!allowExport);
        },
    );

    it.each(['read', 'solve'] as const)(
        'keeps Book across chapters until the member returns to per-item %s',
        async (mode) => {
            mocks.api.getCourse.mockResolvedValue({
                data: { course: { ...course, offeredModes: ['book', 'solve'] } },
            });
            const { study, unmount } = await ready(KEY_A);
            const [first, next] = itemsOf(study().book);
            act(() => {
                study().setMode(first, 'solve');
            });
            act(() => {
                study().setMode(first, 'book');
            });
            act(() => {
                study().select(next);
            });
            expect(study().board?.mode.kind).toBe('book');
            act(() => {
                study().setMode(next, mode);
            });
            expect(study().board?.mode.kind).toBe(mode);
            act(() => {
                study().select(first);
            });
            expect(study().board?.mode.kind).toBe('solve');
            act(() => {
                study().setMode(first, 'book');
            });
            unmount();
            const reopened = await ready(KEY_A);
            expect(reopened.study().board?.mode.kind).toBe('read');
        },
    );

    it('remembers Book separately for courses in a task', async () => {
        mocks.user.dojoCohort = '2400+';
        mocks.api.getCourse.mockImplementation((_type: string, id: string) =>
            Promise.resolve({
                data: { course: { ...(id === 'p1' ? part1 : part2), offeredModes: ['book'] } },
            }),
        );
        const { study } = await ready(null, { kind: 'task', taskId: 'polgar' });
        const first = study().book.chapters[0].items;
        const second = study().book.chapters[1].items;
        act(() => {
            study().setMode(first[0], 'book');
        });
        act(() => {
            study().select(second[0]);
        });
        expect(study().board?.mode.kind).toBe('read');
        act(() => {
            study().select(first[1]);
        });
        expect(study().board?.mode.kind).toBe('book');
    });

    it('accepts Book only while the course offers it, even when another switch is available', async () => {
        const { study } = await ready(KEY_A);
        const chooseBook = () =>
            act(() => {
                study().setMode(study().current, 'book');
            });
        chooseBook();
        expect(study().board?.mode.kind).toBe('read');

        mocks.api.getCourse.mockResolvedValue({
            data: { course: { ...course, offeredModes: ['book'] } },
        });
        await act(async () => {
            await courseStore.refresh(mocks.api, course);
        });
        chooseBook();
        expect(study().board).toMatchObject({ key: `${KEY_A}:book`, mode: { kind: 'book' } });

        act(() => {
            study().setMode(study().current, 'solve');
        });
        expect(study().board?.mode.kind).toBe('read');
        chooseBook();
        mocks.api.getCourse.mockResolvedValue({ data: { course } });
        await act(async () => {
            await courseStore.refresh(mocks.api, course);
        });
        await waitFor(() => expect(study().board?.mode.kind).toBe('read'));
    });

    it('drops a previous Solve override when the course stops offering Solve', async () => {
        const { study } = await ready(KEY_A);
        act(() => {
            study().setMode(study().current, 'solve');
        });
        expect(study().board?.mode.kind).toBe('solve');
        mocks.api.getCourse.mockResolvedValue({
            data: { course: { ...course, offeredModes: ['read'] } },
        });
        await act(async () => {
            await courseStore.refresh(mocks.api, course);
        });
        await waitFor(() => expect(study().board?.mode.kind).toBe('read'));
    });

    /** The first chapter offers every mode through the course. `tag` restricts the second. */
    function restrictSecond(tag: string): Course {
        const stored = {
            ...course,
            offeredModes: ['read', 'solve', 'book'],
            chapters: [
                { name: 'Open', modules: [pgnModule('m1', PGN_A)] },
                { name: 'Restricted', modules: [pgnModule('m2', `${tag}\n${PGN_B}`)] },
            ],
        };
        mocks.api.getCourse.mockResolvedValue({ data: { course: stored } });
        return stored;
    }

    it('preserves the Book preference across chapters where Book is unavailable', async () => {
        restrictSecond('[StudyOfferedModes "solve"]');
        const { study } = await ready(KEY_A);
        const [open, restricted] = itemsOf(study().book);
        act(() => {
            study().setMode(open, 'book');
        });
        act(() => {
            study().select(restricted);
        });
        expect(study().board?.mode.kind).toBe('read');
        act(() => {
            study().setMode(restricted, 'book');
        });
        expect(study().board?.mode.kind).toBe('read');
        act(() => {
            study().setMode(restricted, 'solve');
        });
        expect(study().board?.mode.kind).toBe('solve');
        act(() => {
            study().select(open);
        });
        expect(study().board?.mode.kind).toBe('book');
    });

    it('opens a deep link to a chapter limited to its own mode and refuses the others', async () => {
        restrictSecond('[StudyMode "book"]\n[StudyOfferedModes "own"]');
        const { study } = await ready(KEY_B);
        for (const mode of ['read', 'solve'] as const) {
            act(() => {
                study().setMode(study().current, mode);
            });
            expect(study().board?.mode.kind).toBe('book');
        }
    });

    it('drops an earlier choice as soon as the saved chapter stops offering it', async () => {
        const stored = restrictSecond('[StudyMode "solve"]');
        const { study } = await ready(KEY_B);
        act(() => {
            study().setMode(study().current, 'read');
        });
        expect(study().board?.mode.kind).toBe('read');
        const saved = readCourse(stored).sections[1].items[0];
        const settings = { ...saved.settings, offeredModes: [] };
        act(() => study().showSavedChapter({ ...saved, settings }));
        expect(study().board?.mode.kind).toBe('solve');
        act(() => {
            study().setMode(study().current, 'read');
        });
        expect(study().board?.mode.kind).toBe('solve');
        // Restoring the course modes must not restore the earlier choice of Read.
        act(() => study().showSavedChapter(saved));
        expect(study().board?.mode.kind).toBe('solve');
        act(() => {
            study().setMode(study().current, 'read');
        });
        expect(study().board?.mode.kind).toBe('read');
    });

    it('opens each of the five modes on its own board', async () => {
        restrictSecond('[StudyAllowedModes "read,solve,memorize,lesson,book"]');
        const { study } = await ready(KEY_B);
        const kinds = ['solve', 'memorize', 'lesson', 'book', 'read'] as const;
        for (const kind of kinds) {
            act(() => {
                study().setMode(study().current, kind);
            });
            expect(study().board).toMatchObject({ key: `${KEY_B}:${kind}`, mode: { kind } });
            expect(study().bookMode).toBe(kind === 'book');
        }
        const open = (kind: 'solve' | 'memorize') => {
            act(() => {
                study().setMode(study().current, kind);
            });
            return study().board?.mode;
        };
        expect(open('memorize')).toEqual({ kind: 'memorize', playBothSides: true });
        expect(open('solve')).toEqual({ kind: 'solve', playBothSides: false });
    });

    it.each(['solve', 'memorize'] as const)(
        'does not add %s to an older lesson chapter',
        async (kind) => {
            restrictSecond('[StudyMode "lesson"]\n[StudyOfferedModes "read,solve"]');
            const { study } = await ready(KEY_B);
            expect(study().board?.mode.kind).toBe('lesson');
            act(() => {
                study().setMode(study().current, kind);
            });
            expect(study().board?.mode.kind).toBe('lesson');
        },
    );

    it('returns to the mode the author set after an edit', async () => {
        const stored = restrictSecond('[StudyMode "memorize"]\n[StudyAllowedModes "read,solve"]');
        const { study } = await ready(KEY_B);
        act(() => {
            study().setMode(study().current, 'solve');
        });
        const saved = readCourse(stored).sections[1].items[0];
        act(() => study().showSavedChapter(saved));
        expect(study().board?.mode.kind).toBe('memorize');

        const lesson = { ...saved, plan: { ...saved.plan, mode: 'lesson' as const } };
        act(() => {
            study().setMode(study().current, 'read');
        });
        act(() => study().showSavedChapter(lesson));
        expect(study().board).toMatchObject({ key: `${KEY_B}:lesson`, chapterMode: 'lesson' });
    });

    it('keeps export on a copy of a course that allows it', async () => {
        mocks.api.getCourse.mockResolvedValue({
            data: { course: { ...course, allowExport: true } },
        });
        const copy = copyOf('copy-a', KEY_A, PGN_A, { StudyExport: 'true' });
        mocks.api.listGamesByOwner.mockResolvedValue({ data: { games: [copy] } });
        mocks.api.getGame.mockResolvedValue({ data: copy });
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board?.context.game).toBeDefined());
        expect(study().board?.disableExport).toBe(false);
    });

    it("applies a late save to the correct game's version", async () => {
        const copyA = copyOf('copy-a', KEY_A, PGN_A);
        const copyB = copyOf('copy-b', KEY_B, PGN_B);
        mocks.api.listGamesByOwner.mockResolvedValue({ data: { games: [copyA, copyB] } });
        mocks.api.getGame.mockImplementation((_c: string, id: string) =>
            Promise.resolve({ data: id === 'copy-a' ? copyA : copyB }),
        );
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board?.context.game?.id).toBe('copy-a'));
        const refA = study().board?.context.updatedAtRef;
        expect(refA?.current).toBe('copy-a-v1');

        act(() => {
            study().select(study().book.chapters[1].items[0]);
        });
        await waitFor(() => expect(study().board?.context.game?.id).toBe('copy-b'));
        const refB = study().board?.context.updatedAtRef;
        expect(refB?.current).toBe('copy-b-v1');
        expect(refA?.current).toBe('copy-a-v1');
        expect(refA).not.toBe(refB);
    });

    it('opens the saved copy when one exists', async () => {
        const copy = copyOf('copy-a', KEY_A, PGN_A.replace('d5 *', 'd5 2. c4 *'));
        mocks.api.listGamesByOwner.mockResolvedValue({ data: { games: [copy] } });
        mocks.api.getGame.mockResolvedValue({ data: copy });
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board?.context.game).toBeDefined());
        expect(mocks.api.getGame).toHaveBeenCalledWith('1500-1600', 'copy-a');
        expect(study().board?.context).toMatchObject({ isOwner: true, game: { id: 'copy-a' } });
        expect(study().board?.context.unsaved).toBeUndefined();
    });
});

describe('useStudy: working copies on first edit', () => {
    it('saves edits made during creation in one update before switching to the copy', async () => {
        const create = deferred<{ data: Game }>();
        mocks.api.createGame.mockReturnValue(create.promise);
        mocks.api.updateGame.mockImplementation(
            (_c: string, id: string, req: { pgnText: string }) =>
                Promise.resolve({
                    data: { ...copyOf(id, KEY_A, req.pgnText), updatedAt: `${id}-v2` },
                }),
        );
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board).toBeDefined());
        const chess = attachBoard(study(), PGN_A);

        act(() => {
            chess.move('e4');
        });
        await waitFor(() => expect(mocks.api.createGame).toHaveBeenCalledTimes(1));
        expect(study().pendingEdits).toBe(true);
        const [createReq] = mocks.api.createGame.mock.calls[0] as [
            { pgnText: string; type: string },
        ];
        expect(createReq.type).toBe('clone');
        expect(createReq.pgnText).toContain(`[StudyItem "${KEY_A}"]`);
        expect(createReq.pgnText).toContain('[StudyExport "false"]');
        expect(createReq.pgnText).toMatch(/\[StudyStamp "[0-9a-f]{12}"\]/);
        expect(createReq.pgnText).toContain('2. e4');
        expect(createReq.pgnText).not.toContain('e5');

        act(() => {
            chess.move('e5');
        });
        expect(mocks.api.updateGame).not.toHaveBeenCalled();

        act(() => create.resolve({ data: copyOf('copy-a', KEY_A, createReq.pgnText) }));
        await waitFor(() => expect(study().board?.context.game).toBeDefined());

        expect(mocks.api.createGame).toHaveBeenCalledTimes(1);
        expect(mocks.api.updateGame).toHaveBeenCalledTimes(1);
        const [cohort, id, updateReq] = mocks.api.updateGame.mock.calls[0] as [
            string,
            string,
            { pgnText: string; updatedAt: string; type: string },
        ];
        expect([cohort, id]).toEqual(['1500-1600', 'copy-a']);
        expect(updateReq.type).toBe('editor');
        expect(updateReq.updatedAt).toBe('copy-a-v1');
        expect(updateReq.pgnText).toContain('e5');
        expect(study().pendingEdits).toBe(false);
        expect(study().workedOn.has(KEY_A)).toBe(true);
        expect(study().board?.pgn).toBe(PGN_A);
        expect(study().board?.key).toBe(`${KEY_A}:read`);
    });

    it('saves edits made during the first update before switching to the copy', async () => {
        const create = deferred<{ data: Game }>();
        const update1 = deferred<{ data: Game }>();
        mocks.api.createGame.mockReturnValue(create.promise);
        mocks.api.updateGame
            .mockReturnValueOnce(update1.promise)
            .mockImplementation((_c: string, id: string, req: { pgnText: string }) =>
                Promise.resolve({ data: { ...copyOf(id, KEY_A, req.pgnText), updatedAt: 'v3' } }),
            );
        const { study, result } = await ready(KEY_A);
        await waitFor(() => expect(study().board).toBeDefined());
        const chess = attachBoard(study(), PGN_A);

        act(() => {
            chess.move('e4');
        });
        await waitFor(() => expect(mocks.api.createGame).toHaveBeenCalledTimes(1));
        act(() => {
            chess.move('e5');
        });
        act(() => create.resolve({ data: copyOf('copy-a', KEY_A, PGN_A) }));
        await waitFor(() => expect(mocks.api.updateGame).toHaveBeenCalledTimes(1));
        act(() => {
            chess.move('Nf3');
        });
        expect(study().board?.context.game).toBeUndefined();

        act(() => update1.resolve({ data: { ...copyOf('copy-a', KEY_A, ''), updatedAt: 'v2' } }));
        await waitFor(() => expect(mocks.api.updateGame).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(study().board?.context.game).toBeDefined());
        const second = mocks.api.updateGame.mock.calls[1] as [
            string,
            string,
            { pgnText: string; updatedAt: string },
        ];
        expect(second[2].updatedAt).toBe('v2');
        expect(second[2].pgnText).toContain('Nf3');
        expect(result.current.status === 'ready' && result.current.pendingEdits).toBe(false);
    });

    it('keeps the original game after copy creation fails and retries on the next edit', async () => {
        mocks.api.createGame
            .mockRejectedValueOnce(new Error('boom'))
            .mockResolvedValue({ data: copyOf('copy-a', KEY_A, PGN_A) });
        mocks.api.updateGame.mockImplementation(
            (_c: string, id: string, req: { pgnText: string }) =>
                Promise.resolve({ data: copyOf(id, KEY_A, req.pgnText) }),
        );
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board).toBeDefined());
        const chess = attachBoard(study(), PGN_A);

        act(() => {
            chess.move('e4');
        });
        await waitFor(() => expect(study().copyRequest.isFailure()).toBe(true));
        expect(study().board?.context.unsaved).toBe(true);
        expect(study().pendingEdits).toBe(true);

        act(() => {
            chess.move('e5');
        });
        await waitFor(() => expect(mocks.api.createGame).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(study().board?.context.game).toBeDefined());
        const [secondCreate] = mocks.api.createGame.mock.calls[1] as [{ pgnText: string }];
        expect(secondCreate.pgnText).toContain('e5');
        await waitFor(() => expect(study().copyRequest.isFailure()).toBe(false));
    });

    it('keeps the copy after a failed update and retries against it on the next edit', async () => {
        const create = deferred<{ data: Game }>();
        mocks.api.createGame.mockReturnValue(create.promise);
        mocks.api.updateGame
            .mockRejectedValueOnce(new Error('conflict'))
            .mockImplementation((_c: string, id: string, req: { pgnText: string }) =>
                Promise.resolve({ data: copyOf(id, KEY_A, req.pgnText) }),
            );
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board).toBeDefined());
        const chess = attachBoard(study(), PGN_A);

        act(() => {
            chess.move('e4');
        });
        await waitFor(() => expect(mocks.api.createGame).toHaveBeenCalledTimes(1));
        act(() => {
            chess.move('e5');
        });
        act(() => create.resolve({ data: copyOf('copy-a', KEY_A, PGN_A) }));
        await waitFor(() => expect(study().copyRequest.isFailure()).toBe(true));
        expect(mocks.api.updateGame).toHaveBeenCalledTimes(1);
        expect(study().board?.context.game).toBeUndefined();
        expect(study().pendingEdits).toBe(true);

        act(() => {
            chess.move('Nf3');
        });
        await waitFor(() => expect(mocks.api.updateGame).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(study().board?.context.game).toBeDefined());
        expect(mocks.api.createGame).toHaveBeenCalledTimes(1);
        const second = mocks.api.updateGame.mock.calls[1] as [string, string, { pgnText: string }];
        expect(second[1]).toBe('copy-a');
        expect(second[2].pgnText).toContain('Nf3');
    });

    it('refetches a saved game when the item is reopened after switching away', async () => {
        const copy = copyOf('copy-a', KEY_A, PGN_A);
        mocks.api.listGamesByOwner.mockResolvedValue({ data: { games: [copy] } });
        mocks.api.getGame.mockResolvedValue({ data: copy });
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board?.context.game).toBeDefined());
        expect(mocks.api.getGame).toHaveBeenCalledTimes(1);

        act(() => {
            study().select(study().book.chapters[1].items[0]);
        });
        await waitFor(() => expect(study().board?.key).toBe(`${KEY_B}:read`));
        act(() => {
            study().select(study().book.chapters[0].items[0]);
        });
        await waitFor(() => expect(study().board?.context.game).toBeDefined());
        expect(mocks.api.getGame).toHaveBeenCalledTimes(2);
    });

    it('blocks item changes after a failed save leaves edits pending', async () => {
        mocks.api.createGame.mockRejectedValue(new Error('boom'));
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board).toBeDefined());
        const chess = attachBoard(study(), PGN_A);
        act(() => {
            chess.move('e4');
        });
        await waitFor(() => expect(study().copyRequest.isFailure()).toBe(true));
        expect(study().pendingEdits).toBe(true);

        let accepted = true;
        act(() => {
            accepted = study().select(study().book.chapters[1].items[0]);
        });
        expect(accepted).toBe(false);
        expect(study().current.key).toBe(KEY_A);
    });

    it('blocks item changes while a write is pending', async () => {
        const create = deferred<{ data: Game }>();
        mocks.api.createGame.mockReturnValue(create.promise);
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board).toBeDefined());
        const chess = attachBoard(study(), PGN_A);
        act(() => {
            chess.move('e4');
        });
        await waitFor(() => expect(mocks.api.createGame).toHaveBeenCalledTimes(1));

        const other = study().book.chapters[1].items[0];
        let accepted = true;
        act(() => {
            accepted = study().select(other);
        });
        expect(accepted).toBe(false);
        expect(study().current.key).toBe(KEY_A);
        expect(mocks.updateSearchParams).not.toHaveBeenCalled();
    });
});

describe('useStudy: workbook chapters by cohort', () => {
    function names(study: () => ReturnType<typeof useStudy> & { status: 'ready' }) {
        return study().book.chapters.flatMap((c) => c.items.map((i) => i.name));
    }

    it('loads every part and shows the chapters assigned to the cohort', async () => {
        const { study } = await ready(null, POLGAR_SOURCE);
        expect(mocks.api.getCourse).toHaveBeenCalledTimes(2);
        expect(study().book.title).toBe('Solve Polgar M2s through Problem 12');
        // The 1500-1600 cohort covers problems 7 through 12, all in the first part.
        expect(names(study)).toEqual([
            'Problem 7',
            'Problem 8',
            'Problem 9',
            'Problem 10',
            'Problem 11',
            'Problem 12',
        ]);
        expect(study().session?.mapping).toEqual({
            mapped: true,
            startCount: 6,
            unit: 'exercises',
        });
        expect(study().session?.totalCount).toBe(12);
    });

    it('blocks the workbook if any part is blocked', async () => {
        mocks.api.getCourse.mockImplementation((_type: string, id: string) =>
            Promise.resolve({
                data: { course: id === 'p2' ? part2 : part1, isBlocked: id === 'p2' },
            }),
        );
        const rendered = renderStudy(null, POLGAR_SOURCE);
        await waitFor(() => expect(rendered.result.current.status).toBe('blocked'));
    });

    it('marks the first items up to the saved count and opens the next one', async () => {
        mocks.user = {
            ...mocks.user,
            progress: {
                polgar: {
                    requirementId: 'polgar',
                    counts: { ALL_COHORTS: 9 },
                    minutesSpent: {},
                    updatedAt: '',
                },
            },
        };
        const { study } = await ready(null, POLGAR_SOURCE);
        expect(study().session?.currentCount).toBe(9);
        const keys = study().book.chapters.flatMap((c) => c.items.map((i) => i.key));
        expect([...(study().session?.done ?? [])].sort()).toEqual(keys.slice(0, 3).sort());
        expect(study().current.name).toBe('Problem 10');
    });

    it('includes out-of-order marks in the saved count', async () => {
        // Four problems count as complete. The mark on 12 leaves three to infer at the start.
        mocks.user = {
            ...mocks.user,
            progress: {
                polgar: {
                    requirementId: 'polgar',
                    counts: { ALL_COHORTS: 10 },
                    minutesSpent: {},
                    updatedAt: '',
                },
            },
        };
        const problem12 = 'course:STUDY/p1/p1-m5/0';
        mocks.api.listUserTimeline.mockResolvedValueOnce({
            entries: [
                {
                    requirementId: 'polgar',
                    studyInfo: { items: [studied(problem12)] },
                } as TimelineEntry,
            ],
            lastEvaluatedKey: '',
        });
        const { study } = await ready(null, POLGAR_SOURCE);
        const keys = study().book.chapters.flatMap((c) => c.items.map((i) => i.key));
        expect(keys[5]).toBe(problem12);
        expect([...(study().session?.done ?? [])].sort()).toEqual(
            [...keys.slice(0, 3), problem12].sort(),
        );
        expect(study().current.name).toBe('Problem 10');
    });

    it("shows another cohort's portion of the workbook without a session", async () => {
        const { study } = await ready(null, {
            kind: 'task',
            taskId: 'polgar',
            cohort: '1000-1100',
        });
        expect(study().session).toBeUndefined();
        expect(names(study)).toEqual(['Problem 7', 'Problem 8']);
        expect(mocks.api.listUserTimeline).not.toHaveBeenCalled();
        expect(setClock).not.toHaveBeenCalled();
    });

    it('keeps both chapters of a set without mapping items to counts', async () => {
        const { study } = await ready();
        expect(study().session?.mapping).toEqual({ mapped: false, startCount: 0, unit: '' });
        expect(study().book.chapters).toHaveLength(2);
    });
});

describe("useStudy: the board's own saves", () => {
    it('refuses to switch while the board holds unsaved edits', async () => {
        const { study } = await ready(KEY_A);
        const other = study().book.chapters[1].items[0];
        act(() => study().onBoardUnsaved(true));
        expect(study().canLeaveBoard()).toBe(false);
        expect(study().select(other)).toBe(false);
        expect(study().current.key).toBe(KEY_A);
        act(() => study().onBoardUnsaved(false));
        expect(study().canLeaveBoard()).toBe(true);
        expect(study().select(other)).toBe(true);
    });

    it('updates the saved game and its version only if the response matches', async () => {
        const copy = copyOf('copy-a', KEY_A, PGN_A);
        mocks.api.listGamesByOwner.mockResolvedValue({ data: { games: [copy] } });
        mocks.api.getGame.mockResolvedValue({ data: copy });
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board?.context.game?.id).toBe('copy-a'));
        const ref = study().board?.context.updatedAtRef;
        expect(ref?.current).toBe('copy-a-v1');

        act(() =>
            study().board?.context.onUpdateGame?.({
                ...copy,
                id: 'copy-b',
                updatedAt: 'copy-b-v2',
            }),
        );
        expect(study().board?.context.game?.id).toBe('copy-a');
        expect(ref?.current).toBe('copy-a-v1');

        act(() => study().board?.context.onUpdateGame?.({ ...copy, updatedAt: 'copy-a-v2' }));
        await waitFor(() => expect(study().board?.context.game?.updatedAt).toBe('copy-a-v2'));
        expect(ref?.current).toBe('copy-a-v2');
    });
});

describe('useStudy: the mode of each item', () => {
    const PUZZLE =
        '[Event "Problem 7"]\n[FEN "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1"]\n[SetUp "1"]\n\n1. Ra8# *';

    it('keys the board by mode and uses Solve for positions and Read for games', async () => {
        mocks.api.getCourse.mockImplementation((_type: string, id: string) =>
            Promise.resolve({
                data: {
                    course:
                        id === 'p1'
                            ? {
                                  ...part1,
                                  chapters: [
                                      {
                                          name: 'Problems',
                                          modules: [
                                              { ...pgnModule('p1-m0', PUZZLE), name: 'Problem 7' },
                                              { ...pgnModule('p1-m1', PGN_A), name: 'Game 8' },
                                          ],
                                      },
                                  ],
                              }
                            : part2,
                    isBlocked: false,
                },
            }),
        );
        const { study } = await ready(null, POLGAR_SOURCE);
        await waitFor(() => expect(study().board).toBeDefined());
        const puzzle = study().current;
        expect(study().board).toMatchObject({
            key: `${puzzle.key}:solve`,
            mode: { kind: 'solve', playBothSides: false },
        });

        act(() => {
            study().setMode(puzzle, 'read');
        });
        expect(study().board).toMatchObject({ key: `${puzzle.key}:read`, mode: { kind: 'read' } });

        const game = study().book.chapters[0].items[1];
        act(() => {
            study().select(game);
        });
        await waitFor(() => expect(study().board?.key).toBe(`${game.key}:read`));
        expect(study().board?.mode).toEqual({ kind: 'read' });
        act(() => {
            study().setMode(game, 'solve');
        });
        expect(study().board).toMatchObject({
            key: `${game.key}:solve`,
            mode: { kind: 'solve', playBothSides: false },
        });
    });
});

describe('useStudy: the plan of a course item', () => {
    const PUZZLE =
        '[Event "Mate in one"]\n[FEN "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1"]\n[SetUp "1"]\n\n1. Ra8# *';

    function serve(pgn: string, boardOrientation: 'white' | 'black' = 'white') {
        const single = {
            ...course,
            chapters: [{ name: 'Only', modules: [{ ...pgnModule('m1', pgn), boardOrientation }] }],
        } as unknown as Course;
        mocks.api.getCourse.mockResolvedValue({ data: { course: single, isBlocked: false } });
    }

    it('opens Book by default and keeps a local mode change specific to that chapter', async () => {
        const first = { name: 'Book', modules: [pgnModule('m1', '[StudyMode "book"]\n' + PGN_A)] };
        const second = { name: 'Game', modules: [pgnModule('m2', PGN_B)] };
        const stored = { ...course, offeredModes: ['read', 'book'], chapters: [first, second] };
        mocks.api.getCourse.mockResolvedValue({ data: { course: stored } });
        const { study } = await ready(KEY_A, COURSE_SOURCE);
        expect(study().bookMode).toBe(true);
        expect(study().board?.mode.kind).toBe('book');

        act(() => {
            study().setMode(study().current, 'read');
        });
        expect(study().bookMode).toBe(false);
        act(() => {
            study().setMode(study().current, 'book');
        });
        act(() => {
            study().select(itemsOf(study().book)[1]);
        });
        expect(study().board?.mode.kind).toBe('read');

        const edited = { ...first, modules: [pgnModule('m1', '[StudyMode "lesson"]\n' + PGN_A)] };
        mocks.api.getCourse.mockResolvedValue({
            data: { course: { ...stored, chapters: [edited, second] } },
        });
        await act(async () => {
            await courseStore.refresh(mocks.api, course);
        });
        act(() => {
            study().select(itemsOf(study().book)[0]);
        });
        expect(study().board?.mode.kind).toBe('lesson');
    });

    it('restores the default Book mode after editing and keeps Book selected on another chapter', async () => {
        const stored: Course = {
            ...course,
            offeredModes: ['read', 'book'],
            chapters: [
                { name: 'Book', modules: [pgnModule('m1', '[StudyMode "book"]\n' + PGN_A)] },
                { name: 'Read', modules: [pgnModule('m2', PGN_B)] },
            ],
        };
        mocks.api.getCourse.mockResolvedValue({ data: { course: stored } });
        const { study } = await ready(KEY_B, COURSE_SOURCE);
        const [authoredBook, read] = itemsOf(study().book);
        act(() => {
            study().setMode(read, 'book');
        });
        act(() => {
            study().select(authoredBook);
        });
        expect(study().bookMode).toBe(true);
        const saved = readCourse(stored).sections[0].items[0];
        act(() => {
            study().showSavedChapter({ ...saved, title: 'Edited Book' });
        });
        expect(study().current.name).toBe('Edited Book');
        expect(study().board?.mode.kind).toBe('book');
        act(() => {
            study().select(read);
        });
        expect(study().board?.mode.kind).toBe('book');
    });

    it('opens a Book chapter without moves and allows practice', async () => {
        serve('[StudyMode "book"]\n\n{Introduction} *');
        const { study } = await ready(KEY_A, COURSE_SOURCE);
        expect(study().bookMode).toBe(true);
        act(() => {
            study().setMode(study().current, 'solve');
        });
        expect(study().board?.mode.kind).toBe('solve');
    });

    it.each([
        { side: '', expected: 'white' },
        { side: '[StudySide "black"]\n', expected: 'black' },
    ])(
        'orients Solve to $expected after reading from Black with "$side"',
        async ({ side, expected }) => {
            serve(`[StudyMode "read"]\n${side}\n1. d4 d5 *`, 'black');
            const { study } = await ready(KEY_A, COURSE_SOURCE);
            expect(study().board?.orientation).toBe('black');
            act(() => {
                study().setMode(study().current, 'solve');
            });
            expect(study().board).toMatchObject({ mode: { kind: 'solve' }, orientation: expected });
        },
    );

    it('opens a black lesson and lets the member switch to Read and back', async () => {
        serve('[Event "Lesson"]\n[StudyMode "lesson"]\n[StudySide "black"]\n\n1. e4 e5 *');
        const { study } = await ready(KEY_A, COURSE_SOURCE);
        await waitFor(() => expect(study().board).toBeDefined());
        expect(study().board).toMatchObject({
            key: `${KEY_A}:lesson`,
            mode: { kind: 'lesson' },
            orientation: 'black',
        });
        act(() => {
            study().setMode(study().current, 'read');
        });
        expect(study().board).toMatchObject({ key: `${KEY_A}:read`, chapterMode: 'lesson' });
        act(() => {
            study().setMode(study().current, 'lesson');
        });
        expect(study().board?.key).toBe(`${KEY_A}:lesson`);
    });

    it.each([
        { side: '', orientation: 'black' },
        { side: '[StudySide "white"]\n', orientation: 'white' },
    ])(
        'orients Lesson to $orientation after switching from Memorize with "$side"',
        async ({ side, orientation }) => {
            const tags = `${side}[StudyMode "memorize"]\n[StudyAllowedModes "lesson"]\n`;
            serve(
                `${tags}[FEN "r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1"]\n[SetUp "1"]\n\n1... Ra1# *`,
            );
            const { study } = await ready(KEY_A, COURSE_SOURCE);
            expect(study().board).toMatchObject({
                mode: { kind: 'memorize' },
                orientation: 'white',
            });
            act(() => {
                study().setMode(study().current, 'lesson');
            });
            expect(study().board).toMatchObject({ mode: { kind: 'lesson' }, orientation });
        },
    );

    it('uses the course mode even when the working copy specifies another mode', async () => {
        serve(PUZZLE);
        const copy = copyOf('copy-a', KEY_A, PUZZLE.replace('\n\n', '\n[StudyMode "read"]\n\n'));
        mocks.api.listGamesByOwner.mockResolvedValue({ data: { games: [copy] } });
        mocks.api.getGame.mockResolvedValue({ data: copy });
        const { study } = await ready(KEY_A, COURSE_SOURCE);
        await waitFor(() => expect(study().board?.context.game?.id).toBe('copy-a'));
        expect(study().board).toMatchObject({
            key: `${KEY_A}:solve`,
            mode: { kind: 'solve', playBothSides: false },
            pgn: copy.pgn,
        });
    });

    it('uses the course orientation even when the working copy specifies another side', async () => {
        serve(PGN_A, 'black');
        const copy = { ...copyOf('copy-a', KEY_A, PGN_A), orientation: 'white' } as Game;
        mocks.api.listGamesByOwner.mockResolvedValue({ data: { games: [copy] } });
        mocks.api.getGame.mockResolvedValue({ data: copy });
        const { study } = await ready(KEY_A, COURSE_SOURCE);
        await waitFor(() => expect(study().board?.context.game?.id).toBe('copy-a'));
        expect(study().board).toMatchObject({ mode: { kind: 'read' }, orientation: 'black' });
    });

    it('creates a copy with the side the board shows', async () => {
        serve(PGN_A, 'black');
        mocks.api.createGame.mockRejectedValue(new Error('offline'));
        const { study } = await ready(KEY_A, COURSE_SOURCE);
        await waitFor(() => expect(study().board).toBeDefined());
        const chess = attachBoard(study(), PGN_A);
        act(() => {
            chess.move('e4');
        });
        await waitFor(() => expect(mocks.api.createGame).toHaveBeenCalledTimes(1));
        expect(mocks.api.createGame.mock.calls[0][0]).toMatchObject({ orientation: 'black' });
    });
});

describe("useStudy: the plan of a member's own game", () => {
    const FOLDER_SOURCE: StudySource = { kind: 'task', taskId: 'folder-task' };
    const BLACK_TO_MOVE =
        '[Event "Endgame"]\n[FEN "8/8/8/4k3/8/8/4P3/4K3 b - - 0 1"]\n[SetUp "1"]\n\n1... Kd5 *';

    function serveFolder(game: Partial<Game>) {
        mocks.api.getDirectory.mockResolvedValue({
            data: {
                directory: {
                    owner: 'student',
                    id: 'folder-1',
                    name: 'My games',
                    itemIds: ['1500-1600/g1'],
                    items: {
                        '1500-1600/g1': {
                            type: 'OWNED_GAME',
                            id: '1500-1600/g1',
                            metadata: {
                                cohort: '1500-1600',
                                id: 'g1',
                                owner: 'student',
                                white: 'Me',
                                black: 'Them',
                            },
                        },
                    },
                },
            },
        });
        mocks.api.getGame.mockResolvedValue({
            data: { cohort: '1500-1600', id: 'g1', owner: 'student', headers: {}, ...game },
        });
    }

    it("uses the saved orientation for a member's empty game in Read mode", async () => {
        serveFolder({ pgn: '*', orientation: 'black' });
        const { study } = await ready(null, FOLDER_SOURCE);
        await waitFor(() => expect(study().board).toBeDefined());
        expect(study().board).toMatchObject({ mode: { kind: 'read' }, orientation: 'black' });
    });

    it('defaults to White without a saved orientation even when Black moves next', async () => {
        serveFolder({ pgn: BLACK_TO_MOVE.replace('\n\n', '\n[StudyMode "read"]\n\n') });
        const { study } = await ready(null, FOLDER_SOURCE);
        await waitFor(() => expect(study().board).toBeDefined());
        expect(study().board).toMatchObject({ mode: { kind: 'read' }, orientation: 'white' });
        act(() => {
            study().setMode(study().current, 'solve');
        });
        expect(study().board).toMatchObject({ mode: { kind: 'solve' }, orientation: 'black' });
    });

    it("keeps Memorize selected for a game in the member's folder", async () => {
        serveFolder({ pgn: '[StudyMode "memorize"]\n\n1. e4 e5 *' });
        const { study } = await ready(null, FOLDER_SOURCE);
        await waitFor(() =>
            expect(study().board?.mode).toEqual({ kind: 'memorize', playBothSides: true }),
        );
        act(() => {
            study().setMode(study().current, 'read');
        });
        expect(study().board).toMatchObject({ mode: { kind: 'read' }, chapterMode: 'memorize' });
        act(() => {
            study().setMode(study().current, 'memorize');
        });
        expect(study().board?.mode.kind).toBe('memorize');
    });

    it('opens a position in Solve mode based on its PGN', async () => {
        serveFolder({ pgn: BLACK_TO_MOVE, orientation: 'white' });
        const { study } = await ready(null, FOLDER_SOURCE);
        await waitFor(() => expect(study().board).toBeDefined());
        expect(study().board?.mode).toEqual({ kind: 'solve', playBothSides: false });
    });
});

describe('useStudy: a newer version of an open course', () => {
    const REF = { type: 'STUDY', id: 'study-1' };
    const renamed = {
        ...course,
        revision: 'r2',
        chapters: [
            { name: 'Keres - Smyslov, 1939', modules: [pgnModule('m1', PGN_A)] },
            { name: 'Tal - Botvinnik, 1960', modules: [pgnModule('m2', PGN_B)] },
        ],
    } as unknown as Course;

    async function removeSecondChapter() {
        const remaining = { ...course, revision: 'r2', chapters: course.chapters?.slice(0, 1) };
        mocks.api.getCourse.mockResolvedValue({ data: { course: remaining, isBlocked: false } });
        await act(() => courseStore.refresh(mocks.api, REF));
    }

    it.each([403, 404])('leaves the open course after a confirmed %i', async (status) => {
        const { result } = await ready(KEY_B);
        const error = { isAxiosError: true, response: { status } };
        mocks.api.getCourse.mockRejectedValue(error);
        await act(async () => {
            await expect(courseStore.refresh(mocks.api, REF)).rejects.toBe(error);
        });
        await waitFor(() => expect(result.current).toEqual({ status: 'error', error }));
    });

    it('keeps a removed course closed if the next request fails', async () => {
        const { result } = await ready(KEY_B);
        const gone = { isAxiosError: true, response: { status: 404 } };
        const offline = new Error('offline');
        mocks.api.getCourse.mockRejectedValueOnce(gone).mockRejectedValue(offline);
        await act(async () => {
            await expect(courseStore.refresh(mocks.api, REF)).rejects.toBe(gone);
        });
        await waitFor(() => expect(result.current).toEqual({ status: 'error', error: offline }));
    });

    it('selects a surviving chapter with its own board when the open chapter is removed', async () => {
        const { study } = await ready(KEY_B);
        attachBoard(study(), PGN_B);
        await removeSecondChapter();
        await waitFor(() => expect(study().current.key).toBe(KEY_A));
        expect(itemsOf(study().book).map((item) => item.key)).toEqual([KEY_A]);
        expect(study().board?.latestPgn()).toBe(PGN_A);
    });

    it('keeps the removed chapter until the personal board finishes saving', async () => {
        const { study } = await ready(KEY_B);
        act(() => study().onBoardUnsaved(true));
        await removeSecondChapter();
        expect(study().current.key).toBe(KEY_B);
        act(() => study().onBoardUnsaved(false));
        await waitFor(() => expect(study().current.key).toBe(KEY_A));
    });

    it('keeps the current chapter and course while the editor has unsaved changes', async () => {
        const { result, rerender } = renderHook(
            (dirty: boolean) => useStudy(COURSE_SOURCE, KEY_B, dirty),
            { wrapper, initialProps: false },
        );
        await waitFor(() => expect(result.current.status).toBe('ready'));
        rerender(true);
        await removeSecondChapter();
        expect(result.current).toMatchObject({ status: 'ready', current: { key: KEY_B } });
        if (result.current.status !== 'ready') throw new Error('Expected open editor');
        expect(itemsOf(result.current.book).map((item) => item.key)).toContain(KEY_B);
        rerender(false);
        await waitFor(() => expect(result.current).toMatchObject({ current: { key: KEY_A } }));
    });

    it('keeps a removed course open in the editor until the author releases the draft', async () => {
        const { result, rerender } = renderHook(
            (dirty: boolean) => useStudy(COURSE_SOURCE, KEY_B, dirty),
            { wrapper, initialProps: false },
        );
        await waitFor(() => expect(result.current.status).toBe('ready'));
        rerender(true);
        const error = { isAxiosError: true, response: { status: 404 } };
        mocks.api.getCourse.mockRejectedValue(error);
        await act(async () => {
            await expect(courseStore.refresh(mocks.api, REF)).rejects.toBe(error);
        });
        expect(result.current).toMatchObject({ status: 'ready', current: { key: KEY_B } });
        rerender(false);
        await waitFor(() => expect(result.current).toEqual({ status: 'error', error }));
    });

    it('rebuilds the book and keeps the open item, the marks and the copies', async () => {
        const mark = {
            requirementId: 'task-1',
            studyInfo: { itemKey: KEY_A, itemName: KEY_A },
        } as TimelineEntry;
        mocks.api.listUserTimeline.mockResolvedValue({ entries: [mark], lastEvaluatedKey: '' });
        mocks.api.listGamesByOwner.mockResolvedValue({
            data: { games: [copyOf('copy-a', KEY_A, PGN_A)] },
        });
        const { study } = await ready(KEY_B);
        await waitFor(() => expect(study().board).toBeDefined());
        expect(study().current.name).toBe('Tal vs Botvinnik');

        mocks.api.getCourse.mockResolvedValue({ data: { course: renamed, isBlocked: false } });
        await act(() => courseStore.refresh(mocks.api, REF));

        await waitFor(() =>
            expect(study().book.chapters.map((c) => c.name)).toEqual([
                'Keres - Smyslov, 1939',
                'Tal - Botvinnik, 1960',
            ]),
        );
        expect(study().current).toMatchObject({ key: KEY_B, name: 'Tal - Botvinnik, 1960' });
        expect(study().board?.key).toBe(`${KEY_B}:read`);
        expect(study().session?.done.has(KEY_A)).toBe(true);
        expect(study().workedOn.has(KEY_A)).toBe(true);
        expect(mocks.api.listGamesByOwner).toHaveBeenCalledTimes(1);
    });

    it('preserves the current chapter while it has unsaved edits', async () => {
        mocks.api.createGame.mockRejectedValue(new Error('offline'));
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board).toBeDefined());
        const chess = attachBoard(study(), PGN_A);
        act(() => {
            chess.move('e4');
        });
        await waitFor(() => expect(study().pendingEdits).toBe(true));

        mocks.api.getCourse.mockResolvedValue({ data: { course: renamed, isBlocked: false } });
        await act(() => courseStore.refresh(mocks.api, REF));

        await waitFor(() => expect(study().book.chapters[0].name).toBe('Keres - Smyslov, 1939'));
        expect(study().current).toMatchObject({ key: KEY_A, name: 'Keres vs Smyslov' });
        expect(study().pendingEdits).toBe(true);
    });
});

describe('useStudy: the mode switch and unsaved edits', () => {
    it('blocks mode changes while edits are pending', async () => {
        mocks.api.createGame.mockRejectedValue(new Error('boom'));
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board).toBeDefined());
        let changed: boolean | undefined;
        act(() => {
            changed = study().setMode(study().current, 'solve');
        });
        expect(changed).toBe(true);
        expect(study().board?.key).toBe(`${KEY_A}:solve`);
        act(() => {
            changed = study().setMode(study().current, 'read');
        });
        expect(changed).toBe(true);
        expect(study().board?.key).toBe(`${KEY_A}:read`);

        const chess = attachBoard(study(), PGN_A);
        act(() => {
            chess.move('e4');
        });
        await waitFor(() => expect(study().pendingEdits).toBe(true));
        act(() => {
            changed = study().setMode(study().current, 'solve');
        });
        expect(changed).toBe(false);
        expect(study().board?.key).toBe(`${KEY_A}:read`);
        expect(study().board?.mode).toEqual({ kind: 'read' });
    });
});

describe('useStudy: the PGN a remounted board loads', () => {
    it('opens the stored chapter after editing even when the previous read board is still cached', async () => {
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board).toBeDefined());
        const old = attachBoard(study(), PGN_A);
        const saved = readCourse(course).sections[0].items[0];
        act(() => study().showSavedChapter({ ...saved, title: 'Changed', pgn: PGN_B }));
        expect(study().current.name).toBe('Changed');
        expect(study().board?.latestPgn()).toBe(PGN_B);
        expect(old.renderPgn()).not.toContain('Tal');
        expect(mocks.api.createGame).not.toHaveBeenCalled();
    });

    it('preserves edits and headers when switching modes and back on a new copy', async () => {
        mocks.api.createGame.mockImplementation((req: { pgnText: string }) =>
            Promise.resolve({ data: copyOf('copy-a', KEY_A, req.pgnText) }),
        );
        mocks.api.updateGame.mockImplementation(
            (_c: string, id: string, req: { pgnText: string }) =>
                Promise.resolve({ data: copyOf(id, KEY_A, req.pgnText) }),
        );
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board).toBeDefined());
        expect(study().board?.latestPgn()).toBe(PGN_A);
        const chess = attachBoard(study(), PGN_A);
        act(() => {
            chess.move('e4');
        });
        await waitFor(() => expect(study().board?.context.game).toBeDefined());
        expect(study().pendingEdits).toBe(false);

        act(() => {
            expect(study().setMode(study().current, 'solve')).toBe(true);
        });
        act(() => {
            expect(study().setMode(study().current, 'read')).toBe(true);
        });
        expect(study().board?.key).toBe(`${KEY_A}:read`);
        expect(study().board?.pgn).toBe(PGN_A);
        const latest = study().board?.latestPgn();
        expect(latest).toContain(`[StudyItem "${KEY_A}"]`);
        expect(latest).toMatch(/\[StudyStamp "[0-9a-f]{12}"\]/);
        expect(latest).toContain('2. e4');

        act(() => {
            study().select(study().book.chapters[1].items[0]);
        });
        await waitFor(() => expect(study().board?.key).toBe(`${KEY_B}:read`));
        expect(study().board?.latestPgn()).toBe(PGN_B);
    });

    it('preserves saved edits when switching modes and back on an existing copy', async () => {
        const copyPgn = PGN_A.replace('\n\n', `\n[StudyItem "${KEY_A}"]\n\n`);
        const copy = copyOf('copy-a', KEY_A, copyPgn);
        mocks.api.listGamesByOwner.mockResolvedValue({ data: { games: [copy] } });
        mocks.api.getGame.mockResolvedValue({ data: copy });
        const { study } = await ready(KEY_A);
        await waitFor(() => expect(study().board?.context.game?.id).toBe('copy-a'));
        const chess = attachBoard(study(), copyPgn);
        act(() => {
            chess.move('e4');
        });
        // Saving updates the version ref without replacing the loaded game.
        const ref = study().board?.context.updatedAtRef;
        if (ref) ref.current = 'copy-a-v2';

        act(() => {
            study().setMode(study().current, 'solve');
        });
        act(() => {
            study().setMode(study().current, 'read');
        });
        expect(study().board?.pgn).toBe(copyPgn);
        const latest = study().board?.latestPgn();
        expect(latest).toContain(`[StudyItem "${KEY_A}"]`);
        expect(latest).toContain('2. e4');
        expect(study().board?.context.updatedAtRef?.current).toBe('copy-a-v2');
    });
});

describe('useStudy: marking an item without the dialog', () => {
    const progressAt = (count: number, requirementId = 'polgar', minutes = 30) => ({
        requirementId,
        counts: { ALL_COHORTS: count },
        minutesSpent: { '1500-1600': minutes },
        updatedAt: '',
    });
    let timeline: Partial<TimelineEntry>[];
    beforeEach(() => {
        timeline = [];
        mocks.api.listUserTimeline.mockImplementation(() =>
            Promise.resolve({ entries: [...timeline], lastEvaluatedKey: '' }),
        );
        mocks.updateUser.mockImplementation(
            ({ progress }: { progress: Record<string, RequirementProgress> }) => {
                mocks.user = { ...mocks.user, progress };
            },
        );
    });

    // The create response may omit studyInfo even though the next read includes it.
    const answer = (posted: UpdateUserProgressRequest) => {
        const entry = {
            owner: 'student',
            id: `entry-${timeline.length + 1}`,
            requirementId: posted.requirementId,
            cohort: posted.cohort,
            previousCount: posted.previousCount,
            newCount: posted.newCount,
            dojoPoints: posted.newCount - posted.previousCount,
            totalDojoPoints: posted.newCount - 6,
            minutesSpent: posted.incrementalMinutesSpent,
            totalMinutesSpent: 30 + posted.incrementalMinutesSpent,
            date: posted.date?.toJSDate().toISOString(),
            createdAt: NOW_ISO,
        };
        timeline = [...timeline, { ...entry, studyInfo: posted.studyInfo }];
        mocks.user = {
            ...mocks.user,
            progress: {
                [posted.requirementId]: progressAt(
                    posted.newCount,
                    posted.requirementId,
                    entry.totalMinutesSpent,
                ),
            },
        };
        return Promise.resolve({ data: { user: mocks.user, timelineEntry: entry } });
    };

    const saveDay = (req: UpdateUserTimelineRequest) => {
        timeline = timeline.map(
            (entry) => req.updated.find((edit) => edit.id === entry.id) ?? entry,
        );
        mocks.user = { ...mocks.user, progress: { [req.requirementId]: req.progress } };
        return Promise.resolve({ data: mocks.user });
    };

    const liveServer = (count = 10) => {
        let stored: RequirementProgress = progressAt(count);
        mocks.user = { ...mocks.user, progress: { polgar: stored, ...mocks.user.progress } };
        mocks.api.getUser.mockImplementation(() =>
            Promise.resolve({ data: { ...mocks.user, progress: { polgar: stored } } }),
        );
        mocks.api.updateUserProgress.mockImplementation((posted: UpdateUserProgressRequest) => {
            stored = progressAt(
                posted.newCount,
                posted.requirementId,
                30 + posted.incrementalMinutesSpent,
            );
            return answer(posted);
        });
        mocks.api.updateUserTimeline.mockImplementation((req: UpdateUserTimelineRequest) => {
            stored = req.progress;
            return saveDay(req);
        });
    };

    const paginateTimeline = (pageSize: number) => {
        mocks.api.listUserTimeline.mockImplementation((_owner: string, cursor = '0') => {
            const start = Number(cursor);
            const end = start + pageSize;
            return Promise.resolve({
                entries: timeline.slice(start, end),
                lastEvaluatedKey: end < timeline.length ? String(end) : '',
            });
        });
    };

    it('starts a new entry when switching away from a shared minute goal after graduation', async () => {
        timeline = [
            {
                id: 'before-graduation',
                requirementId: minuteGoal.id,
                cohort: '1400-1500',
                createdAt: NOW_ISO,
                previousCount: 0,
                newCount: 30,
                minutesSpent: 30,
                totalMinutesSpent: 30,
                studyInfo: { items: [], lastMark: 'undone' },
            },
        ];
        mocks.user = {
            ...mocks.user,
            progress: {
                minutes: { ...progressAt(30, minuteGoal.id), minutesSpent: { '1400-1500': 30 } },
            },
            ...toUserFields(paused(minuteGoal.id, 960)),
        };
        mocks.api.getUser.mockResolvedValue({ data: mocks.user });
        mocks.api.updateUserProgress.mockImplementation(answer);
        const { study } = await ready();

        await act(() => study().session?.switchTimer());
        expect(mocks.api.updateUserProgress.mock.lastCall?.[0]).toMatchObject({
            requirementId: minuteGoal.id,
            cohort: '1500-1600',
            previousCount: 30,
            newCount: 46,
            incrementalMinutesSpent: 16,
        });
    });

    it('credits only the time before a remote pause when switching tasks', async () => {
        mocks.user = {
            ...mocks.user,
            progress: { minutes: progressAt(30, minuteGoal.id) },
            ...toUserFields(running(minuteGoal.id, 720)),
        };
        mocks.api.getUser.mockResolvedValue({
            data: { ...mocks.user, ...toUserFields(paused(minuteGoal.id, 120)) },
        });
        mocks.api.updateUserProgress.mockImplementation(answer);
        const { study } = await ready();

        await act(() => study().session?.switchTimer());
        expect(mocks.api.updateUserProgress.mock.lastCall?.[0]).toMatchObject({
            requirementId: minuteGoal.id,
            newCount: 32,
            incrementalMinutesSpent: 2,
        });
    });

    it('keeps the timer running if the student changes cohorts in another tab', async () => {
        mocks.user = { ...mocks.user, ...toUserFields(running(minuteGoal.id, 420)) };
        mocks.api.getUser.mockResolvedValue({
            data: { ...mocks.user, dojoCohort: '1600-1700' },
        });
        mocks.api.updateUserProgress.mockImplementation(answer);
        const { study } = await ready(null, { kind: 'task', taskId: minuteGoal.id });
        await expect(act(() => study().session?.markItemDone(study().current))).rejects.toThrow(
            'cohort changed',
        );
        expect(mocks.api.updateUserProgress).not.toHaveBeenCalled();
        expect(mocks.api.updateUserTimeline).not.toHaveBeenCalled();
        expect(setClock).not.toHaveBeenCalled();
    });

    it('adds elapsed minutes when the student selects Done', async () => {
        mocks.user = { ...mocks.user, ...toUserFields(running(minuteGoal.id, 479)) };
        mocks.api.getUser.mockResolvedValue({ data: mocks.user });
        mocks.api.updateUserProgress.mockImplementation(answer);
        const { study } = await ready(null, { kind: 'task', taskId: minuteGoal.id });
        await act(() => study().session?.markItemDone(study().current));
        expect(mocks.api.updateUserProgress.mock.lastCall?.[0]).toMatchObject({
            newCount: 7,
            incrementalMinutesSpent: 7,
            studyInfo: { lastMark: 'uncounted' },
        });
    });

    it.each([
        { numberOfCohorts: 0, countKey: 'ALL_COHORTS', total: 37 },
        { numberOfCohorts: 1, countKey: 'ALL_COHORTS', total: 37 },
        { numberOfCohorts: -1, countKey: '1500-1600', total: 7 },
    ])(
        'preserves logged minutes after graduation and Undo ($numberOfCohorts)',
        async ({ numberOfCohorts, countKey, total }) => {
            const weekly: CustomTask = {
                id: 'weekly',
                owner: 'student',
                name: 'Weekly study',
                category: RequirementCategory.Middlegames,
                description: '',
                counts: { '1500-1600': 15 },
                scoreboardDisplay: ScoreboardDisplay.Minutes,
                progressBarSuffix: 'Minutes per week',
                numberOfCohorts,
                updatedAt: '',
                material: task.material,
            };
            const oldMinutes = { '1400-1500': 30 };
            const before = {
                ...progressAt(30, weekly.id),
                counts: numberOfCohorts === -1 ? { '1400-1500': 30 } : { ALL_COHORTS: 30 },
                minutesSpent: oldMinutes,
            };
            mocks.user = {
                ...mocks.user,
                customTasks: [weekly],
                progress: { weekly: before },
                ...toUserFields(running(weekly.id, 420)),
            };
            mocks.api.getUser.mockImplementation(() => Promise.resolve({ data: mocks.user }));
            const minutesSpent = { ...oldMinutes, '1500-1600': 7 };
            mocks.api.updateUserProgress.mockImplementation((posted: UpdateUserProgressRequest) => {
                const entry = {
                    id: 'entry-1',
                    requirementId: weekly.id,
                    cohort: posted.cohort,
                    createdAt: NOW_ISO,
                    previousCount: posted.previousCount,
                    newCount: posted.newCount,
                    minutesSpent: posted.incrementalMinutesSpent,
                    totalMinutesSpent: posted.incrementalMinutesSpent,
                    studyInfo: posted.studyInfo,
                };
                timeline = [entry];
                mocks.user.progress = {
                    weekly: {
                        ...before,
                        minutesSpent,
                        counts: { ...before.counts, [countKey]: posted.newCount },
                    },
                };
                return Promise.resolve({ data: { user: mocks.user, timelineEntry: entry } });
            });
            mocks.api.updateUserTimeline.mockImplementation(saveDay);
            const { study } = await ready(null, { kind: 'task', taskId: weekly.id });
            const item = study().current;
            await act(() => study().session?.markItemDone(item));
            expect(mocks.api.updateUserProgress.mock.lastCall?.[0]).toMatchObject({
                previousCount: total - 7,
                newCount: total,
                incrementalMinutesSpent: 7,
            });
            expect(study().session?.currentCount).toBe(7);
            expect(study().session?.canUndo).toBe(true);
            await act(() => study().session?.undoMark(item.key));
            expect(mocks.api.updateUserTimeline.mock.lastCall?.[0]).toMatchObject({
                updated: [{ newCount: total, minutesSpent: 7, studyInfo: { items: [] } }],
                progress: { counts: { [countKey]: total }, minutesSpent },
            });
            expect(study().session?.currentCount).toBe(7);
        },
    );

    it('records the mark and whole minutes and increments the count', async () => {
        mocks.user = { ...mocks.user, ...toUserFields(running('polgar', 479)) };
        const fresh = { ...mocks.user, progress: { polgar: progressAt(10) } };
        mocks.api.getUser.mockResolvedValue({ data: fresh });
        mocks.api.updateUserProgress.mockImplementation(answer);
        const { study } = await ready(null, POLGAR_SOURCE);
        const item = study().current;
        expect(study().session?.done.has(item.key)).toBe(false);

        await act(() => study().session?.markItemDone(item));
        expect(mocks.updateUser).toHaveBeenCalledWith(fresh);
        const [posted] = mocks.api.updateUserProgress.mock.calls[0] as [UpdateUserProgressRequest];
        expect({ ...posted, date: posted.date?.toUTC().toISO() }).toEqual({
            cohort: '1500-1600',
            requirementId: 'polgar',
            previousCount: 10,
            newCount: 11,
            incrementalMinutesSpent: 7,
            date: NOW_ISO,
            notes: '',
            studyInfo: {
                items: [{ key: item.key, name: item.name, minutes: 7, at: NOW_ISO }],
                lastMark: 'counted',
            },
        });
        expect(study().session?.done.has(item.key)).toBe(true);
        expect(study().session?.canUndo).toBe(true);
        // The clock keeps running with 59 seconds left for the next item.
        expect(setClock.mock.calls).toEqual([[running('polgar', 59)]]);
        expect(mocks.trackEvent).toHaveBeenCalledWith('update_progress', {
            requirement_id: 'polgar',
            requirement_name: 'Solve Polgar M2s through Problem {{count}}',
            is_custom_requirement: false,
            dojo_cohort: '1500-1600',
            previous_count: 10,
            new_count: 11,
            incremental_minutes: 7,
        });
    });

    it("logs a paused clock's minutes on Done and resumes the remainder on Next", async () => {
        mocks.user = { ...mocks.user, ...toUserFields(running('polgar', 479)) };
        liveServer();
        const { study, rerender } = await ready(null, POLGAR_SOURCE);
        expect(setClock).not.toHaveBeenCalled();
        mocks.user = { ...mocks.user, ...toUserFields(paused('polgar', 125)) };
        const item = study().current;
        const next = study().book.chapters[0].items.find((i) => i.key !== item.key);
        if (!next) throw new Error('the fixture needs a second item');
        await act(() => study().session?.markItemDone(item, { stop: true }));
        expect(mocks.api.updateUserProgress.mock.calls[0][0]).toMatchObject({
            incrementalMinutesSpent: 2,
            studyInfo: { items: [{ key: item.key, minutes: 2 }] },
        });
        expect(setClock.mock.calls).toEqual([[paused('polgar', 5)]]);
        expect(study().session?.timer).toEqual({ kind: 'attached', pausedBy: 'done' });

        act(() => {
            study().select(next);
        });
        await waitFor(() =>
            expect(setClock.mock.calls).toEqual([[paused('polgar', 5)], [running('polgar', 5)]]),
        );
        rerender();
        expect(study().session?.timer).toEqual({ kind: 'attached', pausedBy: 'nobody' });
    });

    it('stops the clock with Done and leaves it running after a solve', async () => {
        mocks.user = { ...mocks.user, ...toUserFields(running('polgar', 479)) };
        liveServer();
        const { study } = await ready(null, POLGAR_SOURCE);
        const [first, second] = study().book.chapters[0].items.slice(4);
        await act(() => study().session?.markItemDone(first));
        expect(setClock.mock.calls).toEqual([[running('polgar', 59)]]);
        expect(study().session?.timer).toEqual({ kind: 'attached', pausedBy: 'nobody' });

        mocks.user = { ...mocks.user, ...toUserFields(running('polgar', 130)) };
        await act(() => study().session?.markItemDone(second, { stop: true }));
        expect(mocks.api.updateUserTimeline.mock.calls[0][0]).toMatchObject({
            updated: [
                {
                    studyInfo: {
                        items: [
                            { key: first.key, minutes: 7 },
                            { key: second.key, minutes: 2 },
                        ],
                    },
                },
            ],
        });
        expect(setClock.mock.calls).toEqual([[running('polgar', 59)], [paused('polgar', 10)]]);
        expect(study().session?.timer).toEqual({ kind: 'attached', pausedBy: 'done' });
    });

    it('resumes after Done on the next item and respects a manual pause', async () => {
        mocks.user = { ...mocks.user, ...toUserFields(running('polgar', 479)) };
        liveServer();
        const { study, rerender } = await ready(null, POLGAR_SOURCE);
        const chapters = study().book.chapters[0].items;
        const [first, second] = chapters.slice(4);
        const third = chapters[0];
        await act(() => study().session?.markItemDone(first, { stop: true }));
        expect(setClock.mock.calls).toEqual([[paused('polgar', 59)]]);

        act(() => {
            study().select(second);
        });
        await waitFor(() => expect(study().current.key).toBe(second.key));
        await waitFor(() =>
            expect(setClock.mock.calls).toEqual([[paused('polgar', 59)], [running('polgar', 59)]]),
        );
        rerender();
        expect(study().session?.timer).toEqual({ kind: 'attached', pausedBy: 'nobody' });

        // Only the member can resume a clock paused from the footer.
        mocks.user = { ...mocks.user, ...toUserFields(paused('polgar', 80)) };
        act(() => {
            study().select(third);
        });
        await waitFor(() => expect(study().current.key).toBe(third.key));
        expect(setClock.mock.calls).toEqual([[paused('polgar', 59)], [running('polgar', 59)]]);
        expect(clockFrom(mocks.user)).toEqual(paused('polgar', 80));
        expect(study().session?.timer).toEqual({ kind: 'attached', pausedBy: 'member' });
    });

    it('waits for Done to stop the clock before starting it on the next item', async () => {
        mocks.user = { ...mocks.user, ...toUserFields(running('polgar', 479)) };
        liveServer();
        const release = deferred<undefined>();
        mocks.api.updateUserProgress.mockImplementation((posted: UpdateUserProgressRequest) =>
            release.promise.then(() => answer(posted)),
        );
        const { study, rerender } = await ready(null, POLGAR_SOURCE);
        const [first, second] = study().book.chapters[0].items.slice(4);
        let marked = false;
        act(() => {
            void study()
                .session?.markItemDone(first, { stop: true })
                .then(() => (marked = true));
        });
        await waitFor(() => expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1));
        act(() => {
            study().select(second);
        });
        await waitFor(() => expect(study().current.key).toBe(second.key));
        expect(setClock).not.toHaveBeenCalled();

        act(() => release.resolve(undefined));
        await waitFor(() => expect(marked).toBe(true));
        await waitFor(() =>
            expect(setClock.mock.calls).toEqual([[paused('polgar', 59)], [running('polgar', 59)]]),
        );
        rerender();
        expect(study().session?.timer).toEqual({ kind: 'attached', pausedBy: 'nobody' });
    });

    it('waits for Undo to finish before restarting a clock paused by Done', async () => {
        mocks.user = { ...mocks.user, ...toUserFields(running('polgar', 479)) };
        liveServer();
        const release = deferred<undefined>();
        mocks.api.updateUserTimeline.mockImplementation((req: UpdateUserTimelineRequest) =>
            release.promise.then(() => saveDay(req)),
        );
        const { study, rerender } = await ready(null, POLGAR_SOURCE);
        const item = study().current;
        await act(() => study().session?.markItemDone(item, { stop: true }));
        expect(setClock.mock.calls).toEqual([[paused('polgar', 59)]]);

        let undone = false;
        act(() => {
            void study()
                .session?.undoMark(item.key)
                .then(() => (undone = true));
        });
        await waitFor(() => expect(mocks.api.updateUserTimeline).toHaveBeenCalledTimes(1));
        await act(() => Promise.resolve());
        expect(setClock.mock.calls).toEqual([[paused('polgar', 59)]]);
        expect(undone).toBe(false);

        act(() => release.resolve(undefined));
        await waitFor(() => expect(undone).toBe(true));
        expect(setClock.mock.calls).toEqual([[paused('polgar', 59)], [running('polgar', 59)]]);
        expect(study().session?.done.has(item.key)).toBe(false);
        rerender();
        expect(study().session?.timer).toEqual({ kind: 'attached', pausedBy: 'nobody' });
    });

    it("updates today's entry and progress with a second mark", async () => {
        mocks.user = { ...mocks.user, ...toUserFields(running('polgar', 420)) };
        liveServer();
        const { study } = await ready(null, POLGAR_SOURCE);
        const [first, second] = study().book.chapters[0].items.slice(4);
        await act(() => study().session?.markItemDone(first));
        mocks.user = { ...mocks.user, ...toUserFields(running('polgar', 330)) };
        await act(() => study().session?.markItemDone(second));

        expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1);
        expect(mocks.api.updateUserTimeline).toHaveBeenCalledTimes(1);
        expect(mocks.api.updateUserTimeline).toHaveBeenCalledWith({
            requirementId: 'polgar',
            progress: {
                requirementId: 'polgar',
                counts: { ALL_COHORTS: 12 },
                minutesSpent: { '1500-1600': 42 },
                updatedAt: NOW_ISO,
            },
            updated: [
                {
                    owner: 'student',
                    id: 'entry-1',
                    requirementId: 'polgar',
                    cohort: '1500-1600',
                    previousCount: 10,
                    newCount: 12,
                    dojoPoints: 2,
                    totalDojoPoints: 6,
                    minutesSpent: 12,
                    totalMinutesSpent: 42,
                    date: NOW_ISO,
                    createdAt: NOW_ISO,
                    studyInfo: {
                        items: [
                            { key: first.key, name: first.name, minutes: 7, at: NOW_ISO },
                            { key: second.key, name: second.name, minutes: 5, at: NOW_ISO },
                        ],
                        lastMark: 'counted',
                    },
                },
            ],
            deleted: [],
        });
        expect(study().session?.done.has(first.key)).toBe(true);
        expect(study().session?.done.has(second.key)).toBe(true);
        expect(setClock).toHaveBeenLastCalledWith(running('polgar', 30));
        expect(mocks.trackEvent).toHaveBeenCalledTimes(2);
    });

    it("adds a mark to today's entry from an earlier session", async () => {
        mocks.user = { ...mocks.user, progress: { polgar: progressAt(10) } };
        liveServer();
        const problem7 = 'course:STUDY/p1/p1-m0/0';
        const earlier = '2026-10-24T16:00:00.000Z';
        const loaded = {
            owner: 'student',
            id: 'entry-0',
            requirementId: 'polgar',
            cohort: '1500-1600',
            previousCount: 9,
            newCount: 10,
            dojoPoints: 1,
            totalDojoPoints: 4,
            minutesSpent: 20,
            totalMinutesSpent: 30,
            date: earlier,
            createdAt: earlier,
            studyInfo: { items: [{ key: problem7, name: 'Problem 7', minutes: 20, at: earlier }] },
        } as TimelineEntry;
        mocks.api.listUserTimeline.mockResolvedValue({ entries: [loaded], lastEvaluatedKey: '' });
        const { study } = await ready(null, POLGAR_SOURCE);
        const item = study().current;
        expect(item.name).toBe('Problem 11');

        await act(() => study().session?.markItemDone(item));
        expect(mocks.api.updateUserProgress).not.toHaveBeenCalled();
        expect(mocks.api.updateUserTimeline).toHaveBeenCalledTimes(1);
        expect(mocks.api.updateUserTimeline.mock.calls[0][0]).toMatchObject({
            progress: {
                counts: { ALL_COHORTS: 11 },
                minutesSpent: { '1500-1600': 30 },
                updatedAt: NOW_ISO,
            },
            updated: [
                {
                    id: 'entry-0',
                    previousCount: 9,
                    newCount: 11,
                    dojoPoints: 2,
                    totalDojoPoints: 5,
                    minutesSpent: 20,
                    totalMinutesSpent: 30,
                    studyInfo: {
                        items: [
                            { key: problem7, minutes: 20 },
                            { key: item.key, name: item.name, minutes: 0, at: NOW_ISO },
                        ],
                    },
                },
            ],
        });
        expect(study().session?.done.has(item.key)).toBe(true);
    });

    it.each([
        { pageSize: 4, refreshPages: 1 },
        { pageSize: 2, refreshPages: 2 },
    ])(
        'uses $refreshPages timeline requests to mark a solve with $pageSize entries per page',
        async ({ pageSize, refreshPages }) => {
            Settings.defaultZone = 'Europe/Amsterdam';
            liveServer(6);
            const historicalProblem = 'course:STUDY/p1/p1-m5/0';
            const row = (id: string, date: string) => ({
                id,
                date,
                createdAt: date,
                requirementId: 'other',
            });
            const atMidnight = row('2026-10-23_a', '2026-10-23T22:00:00Z');
            timeline = [
                row('2026-10-24_a', NOW_ISO),
                row('2026-10-23_f', '2026-10-23T21:59:59Z'),
                {
                    ...atMidnight,
                    requirementId: 'polgar',
                    studyInfo: { lastMark: 'undone' },
                    previousCount: 6,
                    newCount: 6,
                    minutesSpent: 1,
                    totalMinutesSpent: 30,
                },
                ...Array.from({ length: 32 }, (_, i) => {
                    const date = NOW.minus({ days: i + 2 })
                        .toJSDate()
                        .toISOString();
                    return row(`${date.slice(0, 10)}_a`, date);
                }),
                {
                    ...row('2026-01-01_a', '2026-01-01T12:00:00Z'),
                    requirementId: 'polgar',
                    studyInfo: { items: [studied(historicalProblem)] },
                },
            ];
            paginateTimeline(pageSize);

            const { study } = await ready(null, POLGAR_SOURCE);
            expect(study().session?.done.has(historicalProblem)).toBe(true);
            expect(mocks.api.listUserTimeline).toHaveBeenCalledTimes(timeline.length / pageSize);
            mocks.api.listUserTimeline.mockClear();
            timeline[2] = { ...timeline[2], notes: 'Updated after the Reader opened' };

            await act(() => study().session?.markItemDone(study().current));
            expect(mocks.api.listUserTimeline).toHaveBeenCalledTimes(refreshPages);
            expect(mocks.api.updateUserTimeline.mock.lastCall?.[0]).toMatchObject({
                updated: [{ id: atMidnight.id, notes: 'Updated after the Reader opened' }],
            });
            expect(study().session?.done.has(historicalProblem)).toBe(true);
        },
    );

    it('refreshes a historical entry moved to today without rereading the intervening pages', async () => {
        liveServer(6);
        const oldId = '2026-01-01_a';
        timeline = [
            { id: '2026-10-23_a', date: '2026-10-23T12:00:00Z' },
            { id: '2026-09-01_a', date: '2026-09-01T12:00:00Z' },
            {
                id: oldId,
                date: NOW_ISO,
                createdAt: '2026-01-01T12:00:00Z',
                requirementId: 'polgar',
                studyInfo: { lastMark: 'undone' },
                previousCount: 6,
                newCount: 6,
                minutesSpent: 2,
                totalMinutesSpent: 30,
            },
        ];
        paginateTimeline(1);
        mocks.api.getNewsfeedItem.mockImplementation((_owner: string, id: string) =>
            Promise.resolve({ data: timeline.find((entry) => entry.id === id) }),
        );
        const { study } = await ready(null, POLGAR_SOURCE);
        expect(mocks.api.listUserTimeline).toHaveBeenCalledTimes(3);
        mocks.api.listUserTimeline.mockClear();
        const reactions = {
            coach: {
                username: 'coach',
                displayName: 'Coach',
                cohort: '2000-2100',
                updatedAt: NOW_ISO,
                types: ['like'],
            },
        };
        timeline[2] = { ...timeline[2], reactions };

        await act(() => study().session?.markItemDone(study().current));
        expect(mocks.api.listUserTimeline).toHaveBeenCalledTimes(1);
        expect(mocks.api.getNewsfeedItem).toHaveBeenCalledWith('student', oldId);
        expect(mocks.api.updateUserTimeline.mock.lastCall?.[0]).toMatchObject({
            updated: [{ id: oldId, reactions }],
        });
    });

    it('recovers the Yearly count before marking when the initial history load failed', async () => {
        timeline = [
            { id: '2026-10-23_a', date: '2026-10-23T12:00:00Z', requirementId: 'other' },
            {
                id: '2026-07-01_a',
                date: '2026-07-01T12:00:00Z',
                requirementId: yearly.id,
                previousCount: 0,
                newCount: 4,
            },
        ];
        paginateTimeline(1);
        mocks.api.listUserTimeline
            .mockResolvedValueOnce({ entries: [timeline[0]], lastEvaluatedKey: '1' })
            .mockRejectedValueOnce(new Error('offline'));
        mocks.api.updateUserProgress.mockImplementation(answer);
        const { study } = await ready(null, { kind: 'task', taskId: yearly.id });
        expect(study().session?.historyStatus).toBe('failed');

        await act(() => study().session?.markItemDone(study().current));
        expect(mocks.api.updateUserProgress.mock.lastCall?.[0]).toMatchObject({
            previousCount: 4,
            newCount: 5,
        });
        expect(study().session?.currentCount).toBe(5);
    });

    it('starts a new entry on a new day', async () => {
        liveServer();
        const { study } = await ready(null, POLGAR_SOURCE);
        const [first, second] = study().book.chapters[0].items.slice(4);
        await act(() => study().session?.markItemDone(first));
        Settings.now = () => NOW.plus({ days: 1 }).toMillis();
        await act(() => study().session?.markItemDone(second));

        expect(mocks.api.updateUserTimeline).not.toHaveBeenCalled();
        expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(2);
        const [, [next]] = mocks.api.updateUserProgress.mock.calls as [UpdateUserProgressRequest][];
        expect(next).toMatchObject({
            previousCount: 11,
            newCount: 12,
            studyInfo: {
                items: [{ key: second.key, minutes: 0, at: '2026-10-25T18:00:00.000Z' }],
            },
        });
        expect(next.date?.toUTC().toISO()).toBe('2026-10-25T18:00:00.000Z');
    });

    it('waits for the first mark to create the entry before adding the second', async () => {
        let stored: RequirementProgress = progressAt(10);
        mocks.api.getUser.mockImplementation(() =>
            Promise.resolve({ data: { ...mocks.user, progress: { polgar: stored } } }),
        );
        const release = deferred<undefined>();
        mocks.api.updateUserProgress.mockImplementation((posted: UpdateUserProgressRequest) => {
            stored = progressAt(posted.newCount);
            return release.promise.then(() => answer(posted));
        });
        const { study } = await ready(null, POLGAR_SOURCE);
        const [first, second] = study().book.chapters[0].items;
        let secondSettled = false;
        act(() => {
            void study().session?.markItemDone(first);
            void study()
                .session?.markItemDone(second)
                .then(() => (secondSettled = true));
        });
        await waitFor(() => expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1));
        expect(mocks.api.updateUserProgress.mock.calls[0][0]).toMatchObject({
            studyInfo: { items: [{ key: first.key }] },
            previousCount: 10,
            newCount: 11,
        });
        await act(() => Promise.resolve());
        expect(mocks.api.updateUserTimeline).not.toHaveBeenCalled();
        expect(secondSettled).toBe(false);

        act(() => release.resolve(undefined));
        await waitFor(() => expect(secondSettled).toBe(true));
        expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1);
        expect(mocks.api.updateUserTimeline).toHaveBeenCalledTimes(1);
        expect(mocks.api.updateUserTimeline.mock.calls[0][0]).toMatchObject({
            progress: { counts: { ALL_COHORTS: 12 } },
            updated: [
                {
                    id: 'entry-1',
                    previousCount: 10,
                    newCount: 12,
                    studyInfo: { items: [{ key: first.key }, { key: second.key }] },
                },
            ],
        });
        expect(study().session?.done.has(first.key)).toBe(true);
        expect(study().session?.done.has(second.key)).toBe(true);
    });

    it('logs only the minutes since the previous mark for a queued item', async () => {
        mocks.user = { ...mocks.user, ...toUserFields(running('polgar', 600)) };
        let stored = progressAt(10);
        const read = () =>
            Promise.resolve({ data: { ...mocks.user, progress: { polgar: stored } } });
        // Delay the second refresh until the first mark saves the clock.
        const refresh = deferred<undefined>();
        mocks.api.getUser
            .mockImplementationOnce(read)
            .mockImplementation(() => refresh.promise.then(read));
        const release = deferred<undefined>();
        mocks.api.updateUserProgress.mockImplementation((posted: UpdateUserProgressRequest) => {
            stored = progressAt(posted.newCount);
            const response = answer(posted);
            return mocks.api.updateUserProgress.mock.calls.length === 1
                ? release.promise.then(() => response)
                : response;
        });
        const written = deferred<undefined>();
        setClock.mockImplementationOnce((next: Clock) => {
            mocks.user = { ...mocks.user, ...toUserFields(next) };
            return written.promise;
        });
        const rendered = renderHook(() => useStudy(POLGAR_SOURCE, null), { wrapper });
        await waitFor(() => expect(rendered.result.current.status).toBe('ready'));
        const study = () => rendered.result.current as StudyReady;
        act(() => study().setStudyBoardMounted(true));
        const [first, second] = study().book.chapters[0].items.slice(4);
        act(() => {
            void study().session?.markItemDone(first);
        });
        await waitFor(() => expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1));
        // The member solves the next item while the first post is pending.
        let secondSettled = false;
        act(() => {
            void study()
                .session?.markItemDone(second)
                .then(() => (secondSettled = true));
        });
        act(() => release.resolve(undefined));
        await waitFor(() => expect(setClock).toHaveBeenCalledTimes(1));
        await act(() => Promise.resolve());
        // The second mark must wait for the first clock update before reading the user record.
        expect(mocks.api.getUser).toHaveBeenCalledTimes(1);
        act(() => written.resolve(undefined));
        await waitFor(() => expect(mocks.api.getUser).toHaveBeenCalledTimes(2));
        act(() => refresh.resolve(undefined));
        await waitFor(() => expect(secondSettled).toBe(true));
        expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1);
        expect(mocks.api.updateUserProgress.mock.calls[0][0]).toMatchObject({
            incrementalMinutesSpent: 10,
        });
        expect(mocks.api.updateUserTimeline.mock.calls[0][0]).toMatchObject({
            updated: [
                {
                    minutesSpent: 10,
                    totalMinutesSpent: 40,
                    studyInfo: { items: [{ minutes: 10 }, { minutes: 0 }] },
                },
            ],
        });
    });

    it('skips time tracking when the timer runs on another task', async () => {
        mocks.api.updateUserProgress.mockImplementation(answer);
        mocks.user = { ...mocks.user, ...toUserFields(running('task-1', 600)) };
        mocks.api.getUser.mockResolvedValue({ data: mocks.user });
        const { study } = await ready(null, POLGAR_SOURCE);
        expect(study().session?.timer).toEqual({ kind: 'foreign' });
        await act(() => study().session?.markItemDone(study().current));
        expect(mocks.api.updateUserProgress.mock.calls[0][0]).toMatchObject({
            previousCount: 6,
            newCount: 7,
            incrementalMinutesSpent: 0,
        });
        expect(setClock).not.toHaveBeenCalled();
        expect(clockFrom(mocks.user)).toEqual(running('task-1', 600));
    });

    it('never lowers a count that is already past the target', async () => {
        const fresh = { ...mocks.user, progress: { polgar: progressAt(15) } };
        mocks.api.getUser.mockResolvedValue({ data: fresh });
        mocks.api.updateUserProgress.mockImplementation(answer);
        const { study } = await ready(null, POLGAR_SOURCE);
        await act(() => study().session?.markItemDone(study().current));
        expect(mocks.api.updateUserProgress.mock.calls[0][0]).toMatchObject({
            previousCount: 15,
            newCount: 15,
        });
    });

    it("posts this tab's count when the server read fails", async () => {
        mocks.api.getUser.mockRejectedValue(new Error('offline'));
        mocks.api.updateUserProgress.mockImplementation(answer);
        const { study } = await ready(null, POLGAR_SOURCE);
        await act(() => study().session?.markItemDone(study().current));
        expect(mocks.api.updateUserProgress.mock.calls[0][0]).toMatchObject({
            previousCount: 6,
            newCount: 7,
        });
        expect(mocks.updateUser).not.toHaveBeenCalled();
    });

    it('records a workbook mark without changing the page count', async () => {
        const fresh = { ...mocks.user, progress: { silman: progressAt(40, 'silman') } };
        mocks.api.getUser.mockResolvedValue({ data: fresh });
        mocks.api.updateUserProgress.mockImplementation(answer);
        const { study } = await ready(null, { kind: 'task', taskId: 'silman' });
        expect(study().session?.mapping).toEqual({ mapped: false, startCount: 30, unit: 'pages' });
        const item = study().current;
        await act(() => study().session?.markItemDone(item));
        expect(mocks.api.updateUserProgress.mock.calls[0][0]).toMatchObject({
            requirementId: 'silman',
            previousCount: 40,
            newCount: 40,
            studyInfo: { items: [{ key: item.key, name: item.name, minutes: 0, at: NOW_ISO }] },
        });
        expect(study().session?.done.has(item.key)).toBe(true);
        expect(study().session?.canUndo).toBe(true);
    });

    it('records a set mark without changing the page count', async () => {
        const fresh = { ...mocks.user, progress: { silman1: progressAt(4, 'silman1') } };
        mocks.api.getUser.mockResolvedValue({ data: fresh });
        mocks.api.updateUserProgress.mockImplementation(answer);
        const { study } = await ready(null, { kind: 'task', taskId: 'silman1' });
        expect(study().session?.mapping).toEqual({ mapped: false, startCount: 0, unit: '' });
        const item = study().current;
        await act(() => study().session?.markItemDone(item));
        expect(mocks.api.updateUserProgress.mock.calls[0][0]).toMatchObject({
            requirementId: 'silman1',
            previousCount: 4,
            newCount: 4,
            studyInfo: { items: [{ key: item.key, name: item.name, minutes: 0, at: NOW_ISO }] },
        });
        expect(study().session?.done.has(item.key)).toBe(true);
    });

    it('keeps logged minutes on one entry through Undo, a new mark and the next chapter', async () => {
        mocks.user = { ...mocks.user, ...toUserFields(running('polgar', 420)) };
        liveServer();
        const { study } = await ready(null, POLGAR_SOURCE);
        const item = study().current;
        await act(() => study().session?.markItemDone(item));
        expect(study().session?.done.has(item.key)).toBe(true);
        setClock.mockClear();

        await act(() => study().session?.undoMark(item.key));
        expect(mocks.api.updateUserTimeline).toHaveBeenCalledTimes(1);
        expect(mocks.api.updateUserTimeline).toHaveBeenCalledWith({
            requirementId: 'polgar',
            progress: {
                requirementId: 'polgar',
                counts: { ALL_COHORTS: 10 },
                minutesSpent: { '1500-1600': 37 },
                updatedAt: NOW_ISO,
            },
            updated: [
                {
                    owner: 'student',
                    id: 'entry-1',
                    requirementId: 'polgar',
                    cohort: '1500-1600',
                    previousCount: 10,
                    newCount: 10,
                    dojoPoints: 0,
                    totalDojoPoints: 4,
                    minutesSpent: 7,
                    totalMinutesSpent: 37,
                    date: NOW_ISO,
                    createdAt: NOW_ISO,
                    studyInfo: { items: [], lastMark: 'undone' },
                },
            ],
            deleted: [],
        });
        expect(setClock).not.toHaveBeenCalled();
        expect(timer.onClear).not.toHaveBeenCalled();
        expect(study().session?.done.has(item.key)).toBe(false);
        expect(study().session?.canUndo).toBe(false);

        const next = study().book.chapters[0].items[5];
        await act(() => study().session?.markItemDone(item));
        await act(() => study().session?.markItemDone(next));
        expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1);
        expect(mocks.api.updateUserTimeline).toHaveBeenCalledTimes(3);
        expect(mocks.api.updateUserTimeline.mock.lastCall?.[0]).toMatchObject({
            updated: [
                {
                    id: 'entry-1',
                    minutesSpent: 7,
                    newCount: 12,
                    studyInfo: { items: [{ key: item.key }, { key: next.key }] },
                },
            ],
        });
    });

    it('undoes the second mark and its count increase but keeps all logged minutes', async () => {
        mocks.user = { ...mocks.user, ...toUserFields(running('polgar', 420)) };
        liveServer();
        const { study } = await ready(null, POLGAR_SOURCE);
        const [first, second] = study().book.chapters[0].items.slice(4);
        await act(() => study().session?.markItemDone(first));
        mocks.user = { ...mocks.user, ...toUserFields(running('polgar', 300)) };
        await act(() => study().session?.markItemDone(second));
        setClock.mockClear();

        await act(() => study().session?.undoMark(second.key));
        expect(mocks.api.updateUserTimeline).toHaveBeenCalledTimes(2);
        expect(mocks.api.updateUserTimeline).toHaveBeenLastCalledWith({
            requirementId: 'polgar',
            progress: {
                requirementId: 'polgar',
                counts: { ALL_COHORTS: 11 },
                minutesSpent: { '1500-1600': 42 },
                updatedAt: NOW_ISO,
            },
            updated: [
                {
                    owner: 'student',
                    id: 'entry-1',
                    requirementId: 'polgar',
                    cohort: '1500-1600',
                    previousCount: 10,
                    newCount: 11,
                    dojoPoints: 1,
                    totalDojoPoints: 5,
                    minutesSpent: 12,
                    totalMinutesSpent: 42,
                    date: NOW_ISO,
                    createdAt: NOW_ISO,
                    studyInfo: {
                        items: [{ key: first.key, name: first.name, minutes: 7, at: NOW_ISO }],
                        lastMark: 'undone',
                    },
                },
            ],
            deleted: [],
        });
        expect(setClock).not.toHaveBeenCalled();
        expect(timer.onClear).not.toHaveBeenCalled();
        expect(study().session?.done.has(first.key)).toBe(true);
        expect(study().session?.done.has(second.key)).toBe(false);
        expect(study().session?.canUndo).toBe(false);
    });

    it('keeps the count unchanged when undoing a mark made at the target', async () => {
        mocks.user = { ...mocks.user, progress: { polgar: progressAt(10) } };
        liveServer(11);
        const { study } = await ready(null, POLGAR_SOURCE);
        const [eleven, twelve] = study().book.chapters[0].items.slice(4);
        expect([eleven.name, twelve.name]).toEqual(['Problem 11', 'Problem 12']);
        await act(async () => {
            await Promise.all([
                study().session?.markItemDone(eleven),
                study().session?.markItemDone(twelve),
            ]);
        });
        expect(mocks.api.updateUserTimeline.mock.calls[0][0]).toMatchObject({
            updated: [{ previousCount: 11, newCount: 12 }],
        });

        await act(() => study().session?.undoMark(twelve.key));
        expect(mocks.api.updateUserTimeline.mock.calls[1][0]).toMatchObject({
            progress: { counts: { ALL_COHORTS: 12 } },
            updated: [
                {
                    previousCount: 11,
                    newCount: 12,
                    dojoPoints: 1,
                    totalDojoPoints: 6,
                    studyInfo: { items: [{ key: eleven.key }] },
                },
            ],
        });
    });

    it('offers Undo only for the last item marked', async () => {
        mocks.api.updateUserProgress.mockImplementation(answer);
        const { study } = await ready(null, POLGAR_SOURCE);
        const first = study().current;
        await act(() => study().session?.markItemDone(first));
        expect(study().session?.canUndo).toBe(true);
        act(() => {
            study().select(study().book.chapters[0].items[1]);
        });
        await waitFor(() => expect(study().session?.canUndo).toBe(false));
        act(() => {
            study().select(first);
        });
        await waitFor(() => expect(study().session?.canUndo).toBe(true));
    });

    it.each([
        { initial: 8, afterUndo: 9 },
        { initial: 11, afterUndo: 12 },
    ])(
        'restores only the last mark after reload at count $initial',
        async ({ initial, afterUndo }) => {
            mocks.user = { ...mocks.user, progress: { polgar: progressAt(8) } };
            liveServer(initial);
            const reader = await ready(null, POLGAR_SOURCE);
            const [first, second] = reader.study().book.chapters[0].items.slice(4);
            await act(async () => {
                await Promise.all([
                    reader.study().session?.markItemDone(first),
                    reader.study().session?.markItemDone(second),
                ]);
            });
            reader.unmount();

            const reload = await ready(first.key, POLGAR_SOURCE);
            expect(reload.study().session?.canUndo).toBe(false);
            await act(() => reload.study().session?.undoMark(first.key));
            expect(mocks.api.updateUserTimeline).toHaveBeenCalledTimes(1);
            act(() => {
                reload.study().select(second);
            });
            expect(reload.study().session?.canUndo).toBe(true);
            await act(() => reload.study().session?.undoMark(second.key));
            const [undone] = mocks.api.updateUserTimeline.mock.calls[1] as [
                UpdateUserTimelineRequest,
            ];
            expect(undone.updated).toMatchObject([
                {
                    id: 'entry-1',
                    newCount: afterUndo,
                    studyInfo: { items: [{ key: first.key }] },
                },
            ]);
            reload.unmount();

            const after = await ready(first.key, POLGAR_SOURCE);
            expect(after.study().session?.canUndo).toBe(false);
            await act(() => after.study().session?.undoMark(first.key));
            expect(mocks.api.updateUserTimeline).toHaveBeenCalledTimes(2);
        },
    );

    it('refuses Undo when another tab has logged progress since the mark', async () => {
        liveServer(8);
        const { study, rerender } = await ready(null, POLGAR_SOURCE);
        const item = study().current;
        await act(() => study().session?.markItemDone(item));
        expect(study().session?.canUndo).toBe(true);
        mocks.api.getUser.mockResolvedValue({
            data: { ...mocks.user, progress: { polgar: progressAt(12) } },
        });

        await act(() => study().session?.undoMark(item.key));

        expect(mocks.api.updateUserTimeline).not.toHaveBeenCalled();
        rerender();
        expect(study().session?.canUndo).toBe(false);
    });

    it('hides Undo after reload when the plan raised the count after the mark', async () => {
        liveServer(8);
        const reader = await ready(null, POLGAR_SOURCE);
        const item = reader.study().current;
        await act(() => reader.study().session?.markItemDone(item));
        reader.unmount();
        timeline = [
            {
                ...timeline[0],
                id: 'manual',
                previousCount: 9,
                newCount: 12,
                minutesSpent: 20,
                totalMinutesSpent: 50,
                createdAt: NOW.plus({ minutes: 5 }).toJSDate().toISOString(),
                studyInfo: undefined,
            },
            ...timeline,
        ];
        mocks.user = { ...mocks.user, progress: { polgar: progressAt(12, 'polgar', 50) } };

        mocks.api.getUser.mockResolvedValue({ data: mocks.user });

        const { study } = await ready(item.key, POLGAR_SOURCE);
        expect(study().session?.canUndo).toBe(false);
        await act(() => study().session?.undoMark(item.key));
        expect(mocks.api.updateUserTimeline).not.toHaveBeenCalled();
    });

    it('keeps Undo unavailable for an older mark when the server omits lastMark', async () => {
        liveServer(8);
        const reader = await ready(null, POLGAR_SOURCE);
        const [first, second] = reader.study().book.chapters[0].items.slice(2);
        await act(() => reader.study().session?.markItemDone(first));
        await act(() => reader.study().session?.markItemDone(second));
        await act(() => reader.study().session?.undoMark(second.key));
        reader.unmount();
        const [entry] = timeline;
        expect(entry.studyInfo?.items?.map((item) => item.key)).toEqual([first.key]);
        timeline = [{ ...entry, studyInfo: { items: entry.studyInfo?.items } }];

        const { study } = await ready(first.key, POLGAR_SOURCE);
        expect(study().session?.canUndo).toBe(false);
        await act(() => study().session?.undoMark(first.key));
        expect(mocks.api.updateUserTimeline).toHaveBeenCalledTimes(2);
    });

    it('preserves a time-only row after reload when the server dropped its studyInfo', async () => {
        liveServer(8);
        const reader = await ready(null, POLGAR_SOURCE);
        const item = reader.study().book.chapters[0].items[2];
        await act(() => reader.study().session?.markItemDone(item));
        await act(() => reader.study().session?.undoMark(item.key));
        reader.unmount();
        const timeOnly = { ...timeline[0], studyInfo: undefined };
        timeline = [timeOnly];

        const { study } = await ready(item.key, POLGAR_SOURCE);
        await act(() => study().session?.markItemDone(item));
        expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(2);
        expect(mocks.api.updateUserTimeline).toHaveBeenCalledTimes(1);
        expect(timeline[0]).toEqual(timeOnly);
    });

    it.each([POLGAR_SOURCE, TASK_SOURCE])(
        'refuses a stale-tab Undo after another tab marked a chapter in $taskId',
        async (source) => {
            liveServer(8);
            const tab = await ready(null, source);
            const chapters = itemsOf(tab.study().book);
            const [first, second] = source === POLGAR_SOURCE ? chapters.slice(2) : chapters;
            await act(() => tab.study().session?.markItemDone(first));
            const other = await ready(second.key, source);
            await act(() => other.study().session?.markItemDone(second));
            expect(mocks.api.updateUserTimeline).toHaveBeenCalledTimes(1);

            await act(() => tab.study().session?.undoMark(first.key));
            expect(mocks.api.updateUserTimeline).toHaveBeenCalledTimes(1);
            expect(timeline[0].studyInfo?.items?.map((item) => item.key)).toEqual([
                first.key,
                second.key,
            ]);
        },
    );

    it('preserves a comment and reaction added after load when marking Done', async () => {
        liveServer(8);
        const reader = await ready(null, POLGAR_SOURCE);
        const [first, second] = reader.study().book.chapters[0].items.slice(2);
        await act(() => reader.study().session?.markItemDone(first));
        const comments = [
            {
                id: 'comment',
                owner: 'coach',
                ownerDisplayName: 'Coach',
                ownerCohort: '2000-2100',
                ownerPreviousCohort: '',
                createdAt: NOW_ISO,
                updatedAt: NOW_ISO,
                content: 'Try the other line.',
            },
        ];
        const reactions = {
            coach: {
                username: 'coach',
                displayName: 'Coach',
                cohort: '2000-2100',
                updatedAt: NOW_ISO,
                types: ['like'],
            },
        };
        timeline = [{ ...timeline[0], comments, reactions }];

        await act(() => reader.study().session?.markItemDone(second));
        expect(timeline[0]).toMatchObject({
            comments,
            reactions,
            studyInfo: { items: [{ key: first.key }, { key: second.key }] },
        });
    });

    it("discovers another tab's first mark and keeps it when marking the next chapter", async () => {
        liveServer(8);
        const firstTab = await ready(null, POLGAR_SOURCE);
        const secondTab = await ready(null, POLGAR_SOURCE);
        const [first, second] = firstTab.study().book.chapters[0].items.slice(2);
        await act(() => firstTab.study().session?.markItemDone(first));
        await act(() => secondTab.study().session?.markItemDone(first));
        expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1);
        expect(mocks.api.updateUserTimeline).not.toHaveBeenCalled();

        await act(() => secondTab.study().session?.markItemDone(second));
        expect(timeline).toHaveLength(1);
        expect(timeline[0]).toMatchObject({
            newCount: 10,
            studyInfo: { items: [{ key: first.key }, { key: second.key }] },
        });
    });

    it('skips Undo if the latest count is unavailable', async () => {
        liveServer(8);
        const { study } = await ready(null, POLGAR_SOURCE);
        const item = study().current;
        await act(() => study().session?.markItemDone(item));
        mocks.api.getUser.mockRejectedValue(new Error('offline'));

        await expect(act(() => study().session?.undoMark(item.key))).rejects.toThrow('offline');

        expect(mocks.api.updateUserTimeline).not.toHaveBeenCalled();
        expect(timeline[0].studyInfo?.items).toHaveLength(1);
    });

    it("keeps today's entry and the clock unchanged when the timeline refresh fails", async () => {
        liveServer(8);
        const { study } = await ready(null, POLGAR_SOURCE);
        const [first, second] = study().book.chapters[0].items.slice(2);
        await act(() => study().session?.markItemDone(first));
        mocks.api.listUserTimeline.mockRejectedValue(new Error('offline'));
        setClock.mockClear();

        await expect(act(() => study().session?.markItemDone(second))).rejects.toThrow('offline');

        expect(mocks.api.updateUserTimeline).not.toHaveBeenCalled();
        expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1);
        expect(setClock).not.toHaveBeenCalled();
    });

    it.each([
        { day: 'today', at: NOW_ISO },
        { day: 'yesterday', at: NOW.minus({ days: 1 }).toISO() },
    ])('reads a legacy mark from $day without offering Undo', async ({ at }) => {
        const entry = {
            id: 'old-record',
            requirementId: 'task-1',
            date: at,
            createdAt: at,
            previousCount: 4,
            newCount: 5,
            minutesSpent: 3,
            totalMinutesSpent: 14,
            studyInfo: { itemKey: KEY_A, itemName: 'Master game' },
        };
        mocks.api.listUserTimeline.mockResolvedValue({ entries: [entry], lastEvaluatedKey: '' });
        const { study } = await ready(KEY_A);
        expect(study().session?.done.has(KEY_A)).toBe(true);
        expect(study().session?.canUndo).toBe(false);
        await act(() => study().session?.undoMark(KEY_A));
        expect(mocks.api.updateUserTimeline).not.toHaveBeenCalled();
    });

    it('sends one request for duplicate marks on the same item', async () => {
        const release = deferred<undefined>();
        mocks.api.updateUserProgress.mockImplementation((posted: UpdateUserProgressRequest) =>
            release.promise.then(() => answer(posted)),
        );
        const { study } = await ready(null, POLGAR_SOURCE);
        const item = study().current;
        let settled = 0;
        act(() => {
            void study()
                .session?.markItemDone(item)
                .then(() => settled++);
            void study()
                .session?.markItemDone(item)
                .then(() => settled++);
        });
        await waitFor(() => expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1));
        act(() => release.resolve(undefined));
        await waitFor(() => expect(settled).toBe(2));
        expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1);
        expect(study().session?.done.has(item.key)).toBe(true);

        await act(() => study().session?.markItemDone(item));
        expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1);
    });

    it('applies a queued Undo to the entry created by the pending mark', async () => {
        const fresh = { ...mocks.user, progress: { polgar: progressAt(10) } };
        mocks.api.getUser
            .mockResolvedValueOnce({ data: fresh })
            .mockImplementation(() => Promise.resolve({ data: mocks.user }));
        const release = deferred<undefined>();
        mocks.api.updateUserProgress.mockImplementation((posted: UpdateUserProgressRequest) =>
            release.promise.then(() => answer(posted)),
        );
        mocks.api.updateUserTimeline.mockImplementation(saveDay);
        const { study } = await ready(null, POLGAR_SOURCE);
        const item = study().book.chapters[0].items[4];
        act(() => {
            void study().session?.markItemDone(item);
        });
        await waitFor(() => expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1));
        let undone = false;
        act(() => {
            void study()
                .session?.undoMark(item.key)
                .then(() => (undone = true));
        });
        await act(() => Promise.resolve());
        expect(mocks.api.updateUserTimeline).not.toHaveBeenCalled();
        expect(undone).toBe(false);

        act(() => release.resolve(undefined));
        await waitFor(() => expect(undone).toBe(true));
        expect(mocks.api.updateUserTimeline).toHaveBeenCalledWith({
            requirementId: 'polgar',
            progress: {
                requirementId: 'polgar',
                counts: { ALL_COHORTS: 10 },
                minutesSpent: { '1500-1600': 30 },
                updatedAt: NOW_ISO,
            },
            updated: [
                {
                    owner: 'student',
                    id: 'entry-1',
                    requirementId: 'polgar',
                    cohort: '1500-1600',
                    previousCount: 10,
                    newCount: 10,
                    dojoPoints: 0,
                    totalDojoPoints: 4,
                    minutesSpent: 0,
                    totalMinutesSpent: 30,
                    date: NOW_ISO,
                    createdAt: NOW_ISO,
                    studyInfo: { items: [], lastMark: 'undone' },
                },
            ],
            deleted: [],
        });
        expect(study().session?.done.has(item.key)).toBe(false);
        expect(study().session?.canUndo).toBe(false);
    });

    it('skips Undo if a newer mark replaces the selected one', async () => {
        liveServer();
        const release = deferred<undefined>();
        mocks.api.updateUserTimeline.mockImplementation((req: UpdateUserTimelineRequest) =>
            release.promise.then(() => saveDay(req)),
        );
        const { study } = await ready(null, POLGAR_SOURCE);
        const [first, second] = study().book.chapters[0].items.slice(4);
        await act(() => study().session?.markItemDone(first));
        expect(study().session?.canUndo).toBe(true);
        let undone = false;
        act(() => {
            void study().session?.markItemDone(second);
            void study()
                .session?.undoMark(first.key)
                .then(() => (undone = true));
        });
        act(() => release.resolve(undefined));
        await waitFor(() => expect(undone).toBe(true));
        expect(mocks.api.updateUserTimeline).toHaveBeenCalledTimes(1);
        expect(mocks.api.updateUserTimeline.mock.calls[0][0]).toMatchObject({
            updated: [
                {
                    newCount: 12,
                    studyInfo: { items: [{ key: first.key }, { key: second.key }] },
                },
            ],
        });
        expect(study().session?.done.has(first.key)).toBe(true);
        expect(study().session?.done.has(second.key)).toBe(true);
    });

    it('rejects both callers when the post fails, then posts again on the next attempt', async () => {
        mocks.user = { ...mocks.user, progress: { polgar: progressAt(10) } };
        mocks.api.getUser.mockResolvedValue({
            data: mocks.user,
        });
        const failure = new Error('progress write failed');
        mocks.api.updateUserProgress.mockRejectedValueOnce(failure).mockImplementation(answer);
        const { study } = await ready(null, POLGAR_SOURCE);
        const item = study().current;
        const outcomes: string[] = [];
        act(() => {
            void study()
                .session?.markItemDone(item)
                .then(
                    () => outcomes.push('ok'),
                    () => outcomes.push('failed'),
                );
            void study()
                .session?.markItemDone(item)
                .then(
                    () => outcomes.push('ok'),
                    () => outcomes.push('failed'),
                );
        });
        await waitFor(() => expect(outcomes).toEqual(['failed', 'failed']));
        expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1);
        expect(study().session?.done.has(item.key)).toBe(false);
        expect(study().session?.canUndo).toBe(false);

        await act(() => study().session?.markItemDone(item));
        expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(2);
        expect(mocks.api.updateUserProgress.mock.calls[1][0]).toMatchObject({
            previousCount: 10,
            newCount: 11,
            studyInfo: { items: [{ key: item.key }] },
        });
        expect(study().session?.done.has(item.key)).toBe(true);
        expect(study().session?.canUndo).toBe(true);
    });

    it('waits for Undo to finish before posting a queued mark', async () => {
        let stored: RequirementProgress = progressAt(10);
        mocks.api.getUser.mockImplementation(() =>
            Promise.resolve({ data: { ...mocks.user, progress: { polgar: stored } } }),
        );
        mocks.api.updateUserProgress.mockImplementation((posted: UpdateUserProgressRequest) => {
            stored = progressAt(posted.newCount);
            return answer(posted);
        });
        const release = deferred<undefined>();
        mocks.api.updateUserTimeline.mockImplementation((req: UpdateUserTimelineRequest) => {
            stored = req.progress;
            return release.promise.then(() => saveDay(req));
        });
        const { study } = await ready(null, POLGAR_SOURCE);
        const [first, second] = study().book.chapters[0].items.slice(4);
        await act(() => study().session?.markItemDone(first));
        let marked = false;
        act(() => {
            void study().session?.undoMark(first.key);
            void study()
                .session?.markItemDone(second)
                .then(() => (marked = true));
        });
        await waitFor(() => expect(mocks.api.updateUserTimeline).toHaveBeenCalledTimes(1));
        await act(() => Promise.resolve());
        expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1);
        expect(marked).toBe(false);

        act(() => release.resolve(undefined));
        await waitFor(() => expect(marked).toBe(true));
        expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1);
        expect(mocks.api.updateUserTimeline).toHaveBeenCalledTimes(2);
        expect(mocks.api.updateUserTimeline.mock.calls[1][0]).toMatchObject({
            updated: [
                {
                    id: 'entry-1',
                    studyInfo: { items: [{ key: second.key }] },
                    previousCount: 10,
                    newCount: 11,
                },
            ],
        });
        expect(study().session?.done.has(first.key)).toBe(false);
        expect(study().session?.done.has(second.key)).toBe(true);
    });
});

describe('useStudy: the clock on another task', () => {
    const otherProgress: RequirementProgress = {
        requirementId: 'task-1',
        counts: { ALL_COHORTS: 5 },
        minutesSpent: { '1500-1600': 30 },
        updatedAt: '',
    };
    const foreign = { kind: 'foreign' };
    const onOther = (seconds: number) => {
        mocks.user = {
            ...mocks.user,
            progress: { 'task-1': otherProgress },
            ...toUserFields(paused('task-1', seconds)),
        };
        mocks.api.getUser.mockImplementation(() => Promise.resolve({ data: mocks.user }));
    };

    it('cancels a queued switch if the clock has moved to another task', async () => {
        onOther(1_400);
        const release = deferred<undefined>();
        mocks.api.updateUserProgress.mockImplementation(() =>
            release.promise.then(() => ({
                data: {
                    user: mocks.user,
                    timelineEntry: {
                        id: 'mark',
                        requirementId: 'polgar',
                        previousCount: 10,
                        newCount: 11,
                        createdAt: NOW_ISO,
                    },
                },
            })),
        );
        const { study } = await ready(null, POLGAR_SOURCE);
        const item = study().current;
        act(() => {
            void study().session?.markItemDone(item, { stop: true });
        });
        await waitFor(() => expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1));
        let switched = false;
        act(() => {
            void study()
                .session?.switchTimer()
                .then(() => (switched = true));
        });
        // The navbar moves the clock to a third task while the mark is still posting.
        mocks.user = { ...mocks.user, ...toUserFields(running('task-2', 0)) };
        act(() => release.resolve(undefined));
        await waitFor(() => expect(switched).toBe(true));
        expect(mocks.api.updateUserProgress).toHaveBeenCalledTimes(1);
        expect(setClock).not.toHaveBeenCalled();
        expect(clockFrom(mocks.user)).toEqual(running('task-2', 0));
    });

    it('cancels the switch if the server clock moved to a third task', async () => {
        mocks.api.updateUserProgress.mockResolvedValue({ data: { timelineEntry: {} } });
        onOther(720);
        const { study } = await ready(null, POLGAR_SOURCE);
        mocks.api.getUser.mockResolvedValue({
            data: { ...mocks.user, ...toUserFields(running('task-2', 90)) },
        });

        await act(() => study().session?.switchTimer());
        expect(mocks.api.updateUserProgress).not.toHaveBeenCalled();
        expect(mocks.api.updateUserTimeline).not.toHaveBeenCalled();
        expect(setClock).not.toHaveBeenCalled();
    });

    it('logs whole minutes on the previous task and starts this timer at zero', async () => {
        onOther(1_400);
        const created = { id: 'time-only', requirementId: 'task-1', minutesSpent: 23 };
        mocks.api.updateUserProgress.mockResolvedValue({
            data: { user: mocks.user, timelineEntry: created },
        });
        const { study } = await ready(null, POLGAR_SOURCE);
        expect(study().session?.timer).toEqual(foreign);
        expect(setClock).not.toHaveBeenCalled();

        await act(() => study().session?.switchTimer());
        const [posted] = mocks.api.updateUserProgress.mock.calls[0] as [UpdateUserProgressRequest];
        expect({ ...posted, date: posted.date?.toUTC().toISO() }).toEqual({
            cohort: '1500-1600',
            requirementId: 'task-1',
            previousCount: 5,
            newCount: 5,
            incrementalMinutesSpent: 23,
            date: NOW_ISO,
            notes: '',
        });
        expect(mocks.api.updateUserTimeline).not.toHaveBeenCalled();
        expect(setClock.mock.calls).toEqual([[running('polgar', 0)]]);
        expect(study().session?.timer).toEqual({ kind: 'attached', pausedBy: 'nobody' });
        expect(mocks.trackEvent).toHaveBeenCalledWith('update_progress', {
            requirement_id: 'task-1',
            requirement_name: 'Study Master Games',
            is_custom_requirement: false,
            dojo_cohort: '1500-1600',
            previous_count: 5,
            new_count: 5,
            incremental_minutes: 23,
        });
    });

    it("adds minutes to today's existing Reader entry for the other task", async () => {
        const otherDay = {
            id: 'other-day',
            owner: 'student',
            requirementId: 'task-1',
            cohort: '1500-1600',
            previousCount: 4,
            newCount: 5,
            dojoPoints: 1,
            totalDojoPoints: 5,
            minutesSpent: 10,
            totalMinutesSpent: 30,
            date: NOW_ISO,
            createdAt: NOW_ISO,
            studyInfo: { items: [studied(KEY_A)] },
        } as TimelineEntry;
        mocks.api.listUserTimeline.mockResolvedValue({ entries: [otherDay], lastEvaluatedKey: '' });
        onOther(1_400);
        const { study } = await ready(null, POLGAR_SOURCE);

        const latest = {
            ...otherDay,
            newCount: 6,
            dojoPoints: 2,
            totalDojoPoints: 6,
            minutesSpent: 12,
            totalMinutesSpent: 32,
            studyInfo: { items: [studied(KEY_A), studied(KEY_B)], lastMark: 'counted' },
        };
        mocks.api.listUserTimeline.mockResolvedValue({ entries: [latest], lastEvaluatedKey: '' });
        mocks.api.getUser.mockResolvedValue({
            data: {
                ...mocks.user,
                progress: {
                    'task-1': {
                        ...otherProgress,
                        counts: { ALL_COHORTS: 6 },
                        minutesSpent: { '1500-1600': 32 },
                    },
                },
            },
        });

        await act(() => study().session?.switchTimer());
        expect(mocks.api.updateUserProgress).not.toHaveBeenCalled();
        expect(mocks.api.updateUserTimeline).toHaveBeenCalledWith({
            requirementId: 'task-1',
            progress: {
                ...otherProgress,
                counts: { ALL_COHORTS: 6 },
                minutesSpent: { '1500-1600': 55 },
                updatedAt: NOW_ISO,
            },
            updated: [{ ...latest, minutesSpent: 35, totalMinutesSpent: 55 }],
            deleted: [],
        });
        expect(setClock.mock.calls).toEqual([[running('polgar', 0)]]);
    });

    it('switches without logging time when less than a minute has elapsed', async () => {
        onOther(40);
        const { study } = await ready(null, POLGAR_SOURCE);
        await act(() => study().session?.switchTimer());
        expect(mocks.api.updateUserProgress).not.toHaveBeenCalled();
        expect(mocks.api.updateUserTimeline).not.toHaveBeenCalled();
        expect(mocks.trackEvent).not.toHaveBeenCalled();
        expect(setClock.mock.calls).toEqual([[running('polgar', 0)]]);
    });

    it('leaves the clock on the other task when the log fails', async () => {
        onOther(1_400);
        mocks.api.updateUserProgress.mockRejectedValue(new Error('offline'));
        const { study } = await ready(null, POLGAR_SOURCE);
        await expect(act(() => study().session?.switchTimer())).rejects.toThrow('offline');
        expect(setClock).not.toHaveBeenCalled();
        expect(study().session?.timer).toEqual(foreign);
    });

    it('remembers the timer notice when the clock switches to this task', async () => {
        onOther(40);
        const { study, rerender } = await ready(null, POLGAR_SOURCE);
        expect(study().session?.timerNoticeShown).toBe(false);
        act(() => study().session?.onTimerNoticeShown());
        expect(study().session?.timerNoticeShown).toBe(true);
        mocks.user = { ...mocks.user, ...toUserFields(running('polgar', 0)) };
        rerender();
        expect(study().session?.timer).toEqual({ kind: 'attached', pausedBy: 'nobody' });
        expect(study().session?.timerNoticeShown).toBe(true);
    });
});
