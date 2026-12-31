import { Request, RequestStatus } from '@/api/Request';
import { Link } from '@/components/navigation/Link';
import { CanonicalItem, courseBook, StudyItem } from '@/components/profile/trainingPlan/study/book';
import {
    courseStore,
    ItemId,
    ItemView,
    readCourse,
} from '@/components/profile/trainingPlan/study/courseEditor';
import { allowSubscriberCourses } from '@/components/profile/trainingPlan/study/courseEditor/testing/memberCourses';
import { polgarPart1 } from '@/components/profile/trainingPlan/study/overviewFixtures';
import {
    bookTypography,
    useBookSettings,
} from '@/components/profile/trainingPlan/study/ReaderTypography';
import { BookMapping, resolveMode } from '@/components/profile/trainingPlan/study/selectors';
import type { SolveStatus } from '@/components/profile/trainingPlan/study/SolveBoard';
import { StudyMode, StudySessionState } from '@/components/profile/trainingPlan/study/useStudy';
import { Timer, TimerContext, TimerControlsContext } from '@/components/timer/TimerContext';
import { Course, CourseType } from '@/database/course';
import { SubscriptionStatus } from '@/database/user';
import { renderWithIntl } from '@/i18n/intl.test';
import { Chess } from '@jackstenglein/chess';
import { Chessground } from '@lichess-org/chessground';
import { Key } from '@lichess-org/chessground/types';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import {
    act,
    cleanup,
    fireEvent,
    render,
    renderHook,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import type { DetachedWindowAPI } from 'happy-dom';
import { ReactNode, useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { StudyPage } from './StudyPage';

declare const happyDOM: DetachedWindowAPI;

beforeEach(allowSubscriberCourses);

// The catalog is docked beside the board on a desktop.
const defaultWidth = window.innerWidth;
beforeEach(() => happyDOM.setViewport({ width: 1366 }));
afterEach(() => happyDOM.setViewport({ width: defaultWidth }));

beforeEach(() => {
    mocks.searchParams = new URLSearchParams();
    sessionStorage.clear();
});

const mocks = vi.hoisted(() => ({
    searchParams: new URLSearchParams(),
    useStudy: vi.fn(),
    user: {
        username: 'student',
        dojoCohort: '1500-1600',
        isAdmin: false,
        subscriptionStatus: 'SUBSCRIBED',
    },
    setStudyBoardMounted: vi.fn(),
    board: vi.fn(),
    boardPgn: vi.fn(),
    solvePgn: vi.fn(),
    getCourse: vi.fn(),
    setCourse: vi.fn<(course: Course) => Promise<{ data: Course }>>(),
    guard: vi.fn(),
    confirmLeave: undefined as (() => Promise<boolean>) | undefined,
    router: { push: vi.fn(), replace: vi.fn() },
    showSavedChapter: vi.fn<(item: ItemView) => void>(),
}));

vi.mock('@lichess-org/chessground', { spy: true });

vi.mock('@/auth/Auth', () => ({
    AuthStatus: { Loading: 'Loading', Authenticated: 'Authenticated' },
    useAuth: () => ({ user: mocks.user, status: 'Authenticated' }),
    useFreeTier: () => false,
}));
vi.mock('@/hooks/useNextSearchParams', () => ({
    useNextSearchParams: () => ({
        searchParams: mocks.searchParams,
        setSearchParams: vi.fn(),
        updateSearchParams: (values: Record<string, string>) => {
            for (const [key, value] of Object.entries(values)) mocks.searchParams.set(key, value);
        },
    }),
}));
vi.mock('@/components/profile/trainingPlan/study/CourseOverview', () => ({
    CourseOverview: ({ readerHref }: { readerHref: (key: string) => string }) => (
        <a data-testid='course-overview' href={readerHref('key/1')}>
            Open chapter
        </a>
    ),
}));
vi.mock('@/components/profile/trainingPlan/study/useStudy', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/components/profile/trainingPlan/study/useStudy')>()),
    useStudy: mocks.useStudy,
}));
vi.mock('@/api/Api', () => ({
    useApi: () => ({
        getCourse: mocks.getCourse,
        setCourse: mocks.setCourse,
        listGamesByOwner: () => Promise.resolve({ data: { games: [] } }),
    }),
}));
vi.mock('@/i18n/navigation', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/i18n/navigation')>()),
    usePathname: () => '/study',
    useRouter: () => mocks.router,
}));
vi.mock('@/api/cache/requirements', () => ({
    useRequirements: () => ({
        requirements: [],
        request: { isSent: () => true, isLoading: () => false },
    }),
}));
vi.mock('@/loading/LoadingPage', () => ({ default: () => <div data-testid='loading' /> }));
// Parse the PGN so the mock rejects the same invalid games as the board.
vi.mock('@/board/pgn/PgnBoard', async () => {
    const { Chess } = await import('@jackstenglein/chess');
    const { createContext, useContext } = await import('react');
    const { EngineControlContext } = await import('@/board/pgn/pgnText/engine/EngineControl');
    const chess = new Chess();
    function PgnBoardMock({
        pgn,
        rightTabs,
        slots,
        disableEngine,
        onInitialize,
    }: {
        pgn: string;
        rightTabs: { element: ReactNode }[];
        slots?: { boardButtons?: ReactNode };
        disableEngine?: boolean;
        onInitialize?: (board: unknown, chess: Chess) => void;
    }) {
        mocks.board({ enabled: useContext(EngineControlContext)?.enabled, disableEngine });
        mocks.boardPgn(pgn);
        const [initialize] = useState(() => {
            const game = new Chess({ pgn });
            return () => onInitialize?.({}, game);
        });
        useEffect(initialize, [initialize]);

        return (
            <>
                {slots?.boardButtons}
                {rightTabs[0].element}
            </>
        );
    }
    const ChessContext = createContext({ chess });
    return {
        BlockBoardKeyboardShortcuts: 'blockBoardKeyboardShortcuts',
        ChessContext,
        useChess: () => useContext(ChessContext),
        default: PgnBoardMock,
    };
});
vi.mock('@/components/profile/trainingPlan/study/SolveBoard', () => ({
    SolveBoard: ({
        pgn,
        side,
        onComplete,
        onStatus,
    }: {
        pgn: string;
        side: string;
        onComplete: () => void;
        onStatus: (status: SolveStatus) => void;
    }) => {
        mocks.solvePgn(pgn);
        return (
            <button
                data-testid='solve-complete'
                data-side={side}
                onClick={() => {
                    onStatus({ kind: 'complete' });
                    onComplete();
                }}
            />
        );
    },
}));
vi.mock('@/board/pgn/pgnText/PgnText', () => ({
    UnderboardPgnText: () => <div data-testid='pgn-text' />,
}));
vi.mock(
    '@/app/[locale]/(scoreboard)/courses/[type]/[id]/[chapter]/[module]/PurchaseCoursePage',
    () => ({ default: () => null }),
);
vi.mock('next/navigation', async (importOriginal) => ({
    ...(await importOriginal<typeof import('next/navigation')>()),
    useRouter: () => mocks.router,
}));
vi.mock('next-navigation-guard', () => ({
    useNavigationGuard: ({
        enabled,
        confirm,
    }: {
        enabled: boolean;
        confirm?: () => Promise<boolean>;
    }) => {
        mocks.guard(enabled);
        mocks.confirmLeave = confirm;
        return { active: false, accept: vi.fn(), reject: vi.fn() };
    },
}));

const TASK = { kind: 'task', taskId: 'task-1' } as const;
const PREVIEW_RETURN = '/study/course/STUDY/polgar-1/manage?task=task-1&tab=contents&scroll=217';

/** The intro ignores clicks that arrive too soon after it appears. */
async function startLesson() {
    const button = await screen.findByRole('button', { name: 'Start lesson' });
    await waitFor(() => {
        fireEvent.click(button);
        expect(button).not.toBeInTheDocument();
    });
}

describe('StudyPage cohort links', () => {
    beforeEach(() => {
        mocks.useStudy.mockReset().mockReturnValue({ status: 'loading' });
    });

    afterEach(() => {
        cleanup();
    });

    it("keeps the study session for links to the member's own cohort", async () => {
        mocks.searchParams = new URLSearchParams({ cohort: '1500-1600', item: 'k1' });
        renderWithIntl(<StudyPage source={TASK} />);
        await screen.findByTestId('loading');
        expect(mocks.useStudy).toHaveBeenCalledWith(TASK, 'k1', false, 'reader');
    });

    it('opens links to another cohort in browse mode', async () => {
        mocks.searchParams = new URLSearchParams({ cohort: '1000-1100' });
        renderWithIntl(<StudyPage source={TASK} />);
        await screen.findByTestId('loading');
        expect(mocks.useStudy).toHaveBeenCalledWith(
            { ...TASK, cohort: '1000-1100' },
            null,
            false,
            'reader',
        );
    });
});

const item = (key: string, name: string): CanonicalItem => ({
    kind: 'canonical',
    key,
    id: key as ItemId,
    name,
    pgn: '',
    plan: { mode: 'read', side: 'white' },
    allowExport: false,
});
const first = item('k1', 'Problem 307');
const second = item('k2', 'Problem 308');
const idle: Request = {
    status: RequestStatus.NotSent,
    onStart: vi.fn(),
    onSuccess: vi.fn(),
    onFailure: vi.fn(),
    reset: vi.fn(),
    isLoading: () => false,
    isSent: () => false,
    isFailure: () => false,
};
const timer: Timer = {
    isRunning: false,
    isPaused: false,
    clock: { kind: 'idle' },
    timerSeconds: 0,
    onStart: vi.fn(),
    onPause: vi.fn(),
    onToggle: vi.fn(),
    onClear: vi.fn(),
    showTask: false,
    setShowTask: vi.fn(),
    getClock: () => ({ kind: 'idle' }),
    setClock: vi.fn().mockResolvedValue(undefined),
    reconcile: vi.fn().mockResolvedValue({ kind: 'idle' }),
    getLabel: () => '0:00',
};
const theme = createTheme({ cssVariables: true, colorSchemes: { light: true, dark: true } });

function readyOn(
    mapping: BookMapping,
    options: {
        course?: Course;
        copyPgn?: string;
        exportAllowed?: boolean;
        mode?: StudyMode;
        lesson?: { pgn: string; side: 'white' | 'black' };
        isDone?: boolean;
    } = {},
) {
    const { course, copyPgn, lesson } = options;
    const initialMode: StudyMode = options.mode ?? { kind: lesson ? 'lesson' : 'read' };
    const book = course
        ? courseBook(course)
        : {
              title: 'Polgar',
              chapters: [{ name: 'Problems', items: [first, second] }],
              skipped: 0,
          };
    const session = {
        task: { id: 'task-1', name: 'Polgar', counts: { '1500-1600': 10 }, startCount: 0 },
        cohort: '1500-1600',
        currentCount: 0,
        totalCount: 10,
        mapping,
        done: new Set(options.isDone ? [first.key] : []),
        historyStatus: 'complete' as const,
        timer: { kind: 'attached', pausedBy: 'nobody' },
        markItemDone: vi.fn().mockResolvedValue(undefined),
        undoMark: vi.fn().mockResolvedValue(undefined),
        canUndo: false,
    } as unknown as StudySessionState;
    mocks.useStudy.mockImplementation(() => {
        const [current, setCurrent] = useState(book.chapters[0].items[0]);
        const [mode, setMode] = useState(initialMode);
        return {
            status: 'ready',
            session,
            book,
            current,
            select: (item: StudyItem) => {
                setCurrent(item);
                return true;
            },
            canLeaveBoard: () => true,
            showSavedChapter: mocks.showSavedChapter,
            bookMode: mode.kind === 'book',
            setMode: (_item: StudyItem, next: StudyMode['kind']) => {
                setMode(resolveMode(initialMode, next));
                return true;
            },
            workedOn: new Set(),
            pendingEdits: false,
            onBoardUnsaved: vi.fn(),
            copyRequest: idle,
            board: {
                key: `${current.key}:${mode.kind}`,
                pgn: lesson?.pgn ?? copyPgn ?? '',
                latestPgn: () => lesson?.pgn ?? copyPgn ?? '',
                mode,
                chapterMode: initialMode.kind,
                orientation: lesson?.side ?? 'white',
                context: copyPgn ? { game: { id: 'personal-copy' } } : {},
                disableExport: !options.exportAllowed,
            },
            setStudyBoardMounted: mocks.setStudyBoardMounted,
            onBoardInitialize: vi.fn(),
        };
    });
    renderWithIntl(
        <ThemeProvider theme={theme}>
            <TimerContext.Provider value={timer}>
                <StudyPage source={TASK} />
            </TimerContext.Provider>
        </ThemeProvider>,
    );
    return session;
}

describe('StudyPage: course overview navigation', () => {
    beforeEach(() => {
        mocks.useStudy.mockReset().mockReturnValue({ status: 'ready', current: first });
        mocks.setStudyBoardMounted.mockClear();
    });
    afterEach(cleanup);

    it('keeps the preview on chapter links and exits to the original Manage tab', () => {
        mocks.searchParams = new URLSearchParams({ view: 'contents', preview: PREVIEW_RETURN });
        renderWithIntl(<StudyPage source={TASK} />);
        expect(screen.getByText('Preview mode')).toBeVisible();
        const href = new URL(
            screen.getByRole<HTMLAnchorElement>('link', { name: 'Open chapter' }).href,
        );
        expect(href.pathname).toBe('/study/task-1');
        expect(Object.fromEntries(href.searchParams)).toEqual({
            view: 'read',
            item: 'key/1',
            preview: PREVIEW_RETURN,
        });
        fireEvent.click(screen.getByRole('button', { name: 'Exit preview' }));
        expect(mocks.router.replace).toHaveBeenLastCalledWith(PREVIEW_RETURN);
    });

    it.each(['loading', 'error'])('keeps the exit available during %s', (status) => {
        mocks.searchParams = new URLSearchParams({ view: 'read', preview: PREVIEW_RETURN });
        mocks.useStudy.mockReturnValue({ status, error: 'Offline' });
        renderWithIntl(<StudyPage source={TASK} />);
        expect(screen.getByRole('button', { name: 'Exit preview' })).toBeVisible();
    });

    it('ignores a preview return URL outside Manage', () => {
        mocks.searchParams = new URLSearchParams({ view: 'contents', preview: '//other.invalid' });
        renderWithIntl(<StudyPage source={TASK} />);
        expect(screen.queryByRole('button', { name: 'Exit preview' })).toBeNull();
        expect(screen.getByTestId('course-overview')).toHaveAttribute(
            'href',
            '/study/task-1?item=key%2F1',
        );
    });

    it('links the card to Contents and preserves the cohort in chapter links', () => {
        mocks.searchParams = new URLSearchParams({
            view: 'contents',
            cohort: '1000-1100',
            resume: 'k2',
        });
        renderWithIntl(<StudyPage source={TASK} />);
        expect(mocks.useStudy).toHaveBeenCalledWith(
            { ...TASK, cohort: '1000-1100' },
            'k2',
            false,
            'contents',
        );
        const overview = screen.getByTestId('course-overview');
        const href = new URL((overview as HTMLAnchorElement).href);
        expect(href.pathname).toBe('/study/task-1');
        expect(Object.fromEntries(href.searchParams)).toEqual({
            cohort: '1000-1100',
            item: 'key/1',
        });
        expect(mocks.setStudyBoardMounted).not.toHaveBeenCalled();
    });

    it('shows the cover, introduction and management link before the owner adds a chapter', () => {
        const empty = {
            type: CourseType.Member,
            id: 'student.empty',
            owner: 'student',
            name: 'My empty course',
            coverUrl: '/example-cover.png',
            about: [{ key: 'introduction', text: 'Count the pawns before you move.' }],
        };
        mocks.useStudy.mockReturnValue({
            status: 'empty',
            book: { title: empty.name, skipped: 0, chapters: [] },
            courses: [empty],
        });
        renderWithIntl(
            <StudyPage source={{ kind: 'course', courseType: empty.type, courseId: empty.id }} />,
        );
        expect(screen.getByText('This course has no chapters yet.')).toBeVisible();
        expect(screen.getByText('Count the pawns before you move.')).toBeVisible();
        expect(screen.getByRole('presentation')).toHaveAttribute('src', '/example-cover.png');
        expect(screen.getByRole('link', { name: 'Manage' })).toHaveAttribute(
            'href',
            '/study/course/MEMBER/student.empty/manage',
        );
    });

    it('shows and manages the same course part when the assignment has no chapters', () => {
        mocks.searchParams = new URLSearchParams({ view: 'contents' });
        const courses = ['first', 'second'].map((id) => ({
            type: CourseType.Member,
            id: 'student.' + id,
            owner: 'student',
            name: id,
            coverUrl: '/' + id + '.png',
            about: [{ key: 'introduction', text: id + ' guide' }],
        }));
        mocks.useStudy.mockReturnValue({
            status: 'empty',
            book: { title: 'Empty assignment', skipped: 0, chapters: [] },
            courses,
        });
        renderWithIntl(<StudyPage source={TASK} />);
        expect(screen.getByText('first guide')).toBeVisible();
        expect(screen.queryByText('second guide')).toBeNull();
        expect(screen.getByRole('presentation')).toHaveAttribute('src', '/first.png');
        expect(screen.getByRole('link', { name: 'Manage' })).toHaveAttribute(
            'href',
            '/study/course/MEMBER/student.first/manage?task=task-1',
        );
    });

    it('opens a standalone course at its contents and links directly to its reader', () => {
        renderWithIntl(
            <StudyPage source={{ kind: 'course', courseType: 'MEMBER', courseId: 'personal' }} />,
        );
        const link = screen.getByTestId('course-overview');
        expect(link).toHaveAttribute('href', '/study/course/MEMBER/personal?item=key%2F1');
    });

    it.each([
        { admin: true, done: [], destination: 'part-1' },
        { admin: true, done: [first.key, second.key], destination: 'part-1' },
        { admin: false, done: [], destination: undefined },
    ])(
        'chooses the Manage destination by access and course order: %o',
        ({ admin, done, destination }) => {
            mocks.searchParams = new URLSearchParams({ view: 'manage', resume: second.key });
            mocks.user.isAdmin = admin;
            mocks.router.replace.mockReset();
            const courses = ['part-1', 'part-2'].map((id) => ({
                type: CourseType.Study,
                id,
                owner: 'staff',
            }));
            mocks.useStudy.mockReturnValue({
                status: 'ready',
                courses,
                current: second,
                book: {
                    chapters: [
                        { course: courses[0], items: [first] },
                        { course: courses[1], items: [second] },
                    ],
                },
                session: { done: new Set(done) },
            });
            renderWithIntl(<StudyPage source={TASK} />);
            if (destination)
                expect(mocks.router.replace).toHaveBeenCalledWith(
                    `/study/course/STUDY/${destination}/manage?task=task-1`,
                );
            else {
                expect(mocks.router.replace).not.toHaveBeenCalled();
                expect(screen.getByTestId('course-overview')).toBeVisible();
            }
        },
    );

    it('links the catalog title back to the course overview in the same cohort', () => {
        mocks.searchParams = new URLSearchParams({
            item: 'k1',
            cohort: '1000-1100',
        });
        readyOn({ mapped: false, startCount: 0, unit: '' });
        const link = screen.getByRole<HTMLAnchorElement>('link', { name: 'Polgar' });
        const href = new URL(link.href);
        expect(href.pathname).toBe('/study/task-1');
        expect(Object.fromEntries(href.searchParams)).toEqual({
            view: 'contents',
            cohort: '1000-1100',
            resume: 'k1',
        });
    });
});

describe('StudyPage: editing a chapter', () => {
    const [section] = polgarPart1.chapters ?? [];
    const dojoCourse = {
        ...polgarPart1,
        owner: 'staff',
        chapters: [{ ...section, modules: section.modules.slice(0, 2) }],
    };
    const memberCourse = {
        ...dojoCourse,
        type: CourseType.Member,
        owner: 'student',
        id: 'student.games',
    };
    const mapping = { mapped: false, startCount: 0, unit: '' };
    const titleField = () => screen.findByRole('textbox', { name: 'Chapter name' });
    const pencil = () => screen.getByRole('button', { name: 'Edit chapter' });
    const save = () => screen.getByRole('button', { name: 'Save' });
    const finish = async () => {
        await waitFor(() => expect(save()).toBeEnabled());
        fireEvent.click(save());
    };
    const rename = async (value: string) => {
        const title = await titleField();
        await waitFor(() => expect(title).toBeEnabled());
        fireEvent.change(title, { target: { value } });
        fireEvent.blur(title);
        return title;
    };
    const answer = async (choice: 'Save' | 'Discard' | 'Stay') => {
        const dialog = await screen.findByRole('dialog', { name: 'Save your changes?' });
        fireEvent.click(within(dialog).getByRole('button', { name: choice }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    };

    beforeEach(() => {
        sessionStorage.clear();
        mocks.user.isAdmin = false;
        mocks.user.subscriptionStatus = SubscriptionStatus.Subscribed;
        mocks.getCourse.mockReset().mockResolvedValue({ data: { course: memberCourse } });
        mocks.setCourse.mockReset().mockImplementation((body) => Promise.resolve({ data: body }));
        mocks.setStudyBoardMounted.mockClear();
        mocks.showSavedChapter.mockClear();
        mocks.guard.mockClear();
        mocks.router.push.mockClear();
    });
    afterEach(cleanup);

    it('lets the owner edit in place without navigating or recording progress', async () => {
        const location = window.location.href;
        const session = readyOn(mapping, { course: memberCourse });
        expect(mocks.setStudyBoardMounted).toHaveBeenLastCalledWith(true);
        expect(screen.getByTestId('study-footer')).toContainElement(pencil());
        fireEvent.click(pencil());
        expect(await titleField()).toHaveValue('Problem 307');
        expect(mocks.setStudyBoardMounted).toHaveBeenLastCalledWith(false);
        // The catalog is open and has no Save of its own.
        expect(screen.getByTestId('study-catalog')).toBeVisible();
        expect(screen.getByTestId('study-panel')).toContainElement(save());
        await finish();
        await screen.findByRole('button', { name: 'Edit chapter' });
        expect(mocks.setStudyBoardMounted).toHaveBeenLastCalledWith(true);
        expect(window.location.href).toBe(location);
        expect(session.markItemDone).not.toHaveBeenCalled();
    });

    const gear = () => screen.getByRole('button', { name: /^Chapter settings for/ });

    it('opens and closes chapter settings beside the board without saving', async () => {
        readyOn(mapping, { course: memberCourse });
        expect(screen.queryByTestId('study-section-settings')).toBeNull();
        fireEvent.click(pencil());
        await titleField();
        act(() => gear().focus());
        fireEvent.click(gear());
        expect(screen.getByTestId('study-panel')).toContainElement(
            screen.getByTestId('section-settings'),
        );
        expect(screen.queryByRole('textbox', { name: 'Chapter name' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Close chapter settings' }));
        expect(gear()).toHaveFocus();
        expect(await titleField()).toHaveValue('Problem 307');

        fireEvent.click(gear());
        fireEvent.click(screen.getAllByTestId('study-item')[0]);
        await waitFor(() => expect(screen.queryByTestId('section-settings')).toBeNull());
        await finish();
        await screen.findByRole('button', { name: 'Edit chapter' });
        expect(screen.queryByTestId('study-section-settings')).toBeNull();
        expect(mocks.setCourse).not.toHaveBeenCalled();
    });

    it('saves chapter settings through the open editor and keeps every key', async () => {
        const [before] = readCourse(memberCourse).sections;
        readyOn(mapping, { course: memberCourse });
        fireEvent.click(pencil());
        await titleField();
        await waitFor(() => expect(save()).toBeEnabled());
        fireEvent.click(gear());
        const title = screen.getByRole('textbox', { name: 'Chapter title' });
        fireEvent.change(title, { target: { value: 'Mates' } });
        fireEvent.blur(title);
        const box = screen.getByRole('checkbox', { name: 'Memorize' });
        fireEvent.click(box);
        await finish();
        await screen.findByRole('button', { name: 'Edit chapter' });
        expect(mocks.setCourse).toHaveBeenCalledTimes(1);
        const [saved] = readCourse(mocks.setCourse.mock.calls[0][0]).sections;
        expect(saved).toMatchObject({ id: before.id, name: 'Mates' });
        expect(saved.offeredModes).toContain('memorize');
        expect(saved.items.map((i) => i.key)).toEqual(before.items.map((i) => i.key));
        expect(saved.items.map((i) => i.settings.offeredModes)).toEqual([undefined, undefined]);
    });

    it('shows the saved chapter before reopening the annotated copy', async () => {
        const copyPgn = '1. d4 { My personal note } *';
        readyOn(mapping, { course: memberCourse, copyPgn });
        expect(mocks.boardPgn).toHaveBeenLastCalledWith(copyPgn);
        fireEvent.click(pencil());
        await titleField();
        await finish();
        await screen.findByRole('button', { name: 'Open your copy' });
        const saved = mocks.showSavedChapter.mock.lastCall?.[0];
        expect(saved?.key).toBe(courseBook(memberCourse).chapters[0].items[0].key);
        expect(mocks.boardPgn).toHaveBeenLastCalledWith(saved?.pgn);
        expect(screen.queryByTestId('study-your-copy')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Open your copy' }));
        expect(mocks.boardPgn).toHaveBeenLastCalledWith(copyPgn);
    });

    it('shows the saved Book chapter before reopening the annotated copy', async () => {
        const course = { ...memberCourse, defaultMode: 'book' };
        mocks.getCourse.mockResolvedValue({ data: { course } });
        readyOn(mapping, { course, copyPgn: '1. d4 { My note } *', mode: { kind: 'book' } });
        expect(screen.getByRole('button', { name: '1. d4' })).toBeVisible();
        fireEvent.click(pencil());
        await titleField();
        await finish();
        const openCopy = await screen.findByRole('button', { name: 'Open your copy' });
        expect(screen.queryByRole('button', { name: '1. e4' })).toBeInTheDocument();
        fireEvent.click(openCopy);
        expect(screen.getByRole('button', { name: '1. d4' })).toBeVisible();
    });

    it('keeps the edit button next to Book settings when all modes are available', async () => {
        readyOn(mapping, {
            course: {
                ...memberCourse,
                defaultMode: 'book',
                offeredModes: ['read', 'solve', 'book'],
            },
            copyPgn: '1. d4 *',
            mode: { kind: 'book' },
        });
        const buttons = within(screen.getByTestId('study-footer')).getAllByRole('button');
        const names = ['Full screen', 'Edit chapter', 'Book settings', 'Read', 'Solve', 'Book'];
        const tools = buttons.slice(-names.length);
        names.forEach((name, index) => expect(tools[index]).toHaveAccessibleName(name));
        fireEvent.click(pencil());
        expect(await titleField()).toHaveValue('Problem 307');
    });

    it('opens the editor when the reader cannot show the PGN', async () => {
        readyOn(mapping, {
            course: memberCourse,
            copyPgn: '[Event "A"]\n\n1. e4 (1. d4 e5 *',
        });
        await screen.findByText('Invalid PGN');
        expect(screen.queryByTestId('study-panel')).toBeNull();
        fireEvent.click(pencil());
        expect(await titleField()).toHaveValue('Problem 307');
    });

    it('returns to the unmodified reader on Cancel', async () => {
        const copyPgn = '1. d4 { My personal note } *';
        readyOn(mapping, { course: memberCourse, copyPgn });
        fireEvent.click(pencil());
        await rename('Never saved');
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        await answer('Discard');
        expect(await screen.findByRole('button', { name: 'Edit chapter' })).toBeVisible();
        expect(mocks.setCourse).not.toHaveBeenCalled();
        expect(mocks.showSavedChapter).not.toHaveBeenCalled();
        expect(mocks.boardPgn).toHaveBeenLastCalledWith(copyPgn);
        expect(screen.queryByRole('button', { name: 'Open your copy' })).toBeNull();
        expect(mocks.guard).toHaveBeenLastCalledWith(false);
    });

    it('lets the member stay or discard edits before switching chapters', async () => {
        readyOn(mapping, { course: memberCourse });
        fireEvent.click(pencil());
        const title = await rename('Never saved');
        fireEvent.click(screen.getAllByTestId('study-item')[1]);
        await answer('Stay');
        expect(title).toHaveValue('Never saved');
        expect(screen.getAllByTestId('study-item')[0]).toHaveClass('Mui-selected');

        fireEvent.click(screen.getAllByTestId('study-item')[1]);
        await answer('Discard');
        await waitFor(() =>
            expect(screen.getByRole('textbox', { name: 'Chapter name' })).toHaveValue(
                'Problem 308',
            ),
        );
        expect(mocks.setCourse).not.toHaveBeenCalled();
    });

    it('asks about unsaved edits before navigating away', async () => {
        readyOn(mapping, { course: memberCourse });
        expect(mocks.confirmLeave).toBeUndefined();
        fireEvent.click(pencil());
        await rename('Never saved');
        expect(mocks.guard).toHaveBeenLastCalledWith(true);

        let leaving = mocks.confirmLeave?.();
        await answer('Stay');
        expect(await leaving).toBe(false);
        expect(mocks.guard).toHaveBeenLastCalledWith(true);

        leaving = mocks.confirmLeave?.();
        await answer('Discard');
        expect(await leaving).toBe(true);
        expect(mocks.guard).toHaveBeenLastCalledWith(false);
        expect(mocks.setCourse).not.toHaveBeenCalled();
    });

    it('offers to restore unsaved edits after a reload', async () => {
        readyOn(mapping, { course: memberCourse });
        fireEvent.click(pencil());
        await rename('Local name');
        fireEvent(window, new Event('pagehide'));
        cleanup();

        readyOn(mapping, { course: memberCourse });
        fireEvent.click(await screen.findByRole('button', { name: 'Restore' }));
        expect(await titleField()).toHaveValue('Local name');
        expect(mocks.setCourse).not.toHaveBeenCalled();
        await finish();
        expect(await screen.findByRole('button', { name: 'Edit chapter' })).toBeVisible();
        expect(mocks.setCourse).toHaveBeenCalledOnce();
    });

    it('waits for the previous chapter to save before editing the chosen chapter', async () => {
        let acknowledge: () => void = () => {
            throw new Error('Save never started');
        };
        mocks.setCourse.mockImplementationOnce(
            (body: Course) =>
                new Promise((resolve) => {
                    acknowledge = () => resolve({ data: body });
                }),
        );
        readyOn(mapping, { course: memberCourse });
        fireEvent.click(pencil());
        const title = await rename('Development');
        fireEvent.click(screen.getAllByTestId('study-item')[1]);
        await answer('Save');
        await waitFor(() => expect(mocks.setCourse).toHaveBeenCalledTimes(1));
        expect(readCourse(mocks.setCourse.mock.calls[0][0]).sections[0].items[0].title).toBe(
            'Development',
        );
        expect(title).toHaveValue('Development');
        act(() => {
            acknowledge();
        });
        await waitFor(() =>
            expect(screen.getByRole('textbox', { name: 'Chapter name' })).toHaveValue(
                'Problem 308',
            ),
        );
        expect(mocks.guard).toHaveBeenLastCalledWith(false);
    });

    async function openMemberReader(id: string, settings: Partial<Course> = {}) {
        mocks.searchParams.set('view', 'read');
        const course = { ...memberCourse, ...settings, id };
        mocks.getCourse.mockResolvedValue({ data: { course } });
        const { useStudy } = await vi.importActual<
            typeof import('@/components/profile/trainingPlan/study/useStudy')
        >('@/components/profile/trainingPlan/study/useStudy');
        mocks.useStudy.mockImplementation(useStudy);
        renderWithIntl(
            <ThemeProvider theme={theme}>
                <TimerControlsContext.Provider value={timer}>
                    <TimerContext.Provider value={timer}>
                        <Link href='/games'>My games</Link>
                        <StudyPage
                            source={{
                                kind: 'course',
                                courseType: course.type,
                                courseId: course.id,
                            }}
                        />
                    </TimerContext.Provider>
                </TimerControlsContext.Provider>
            </ThemeProvider>,
        );
        if (!mocks.searchParams.has('preview'))
            await screen.findByRole('button', { name: 'Edit chapter' });
        expect(await screen.findByTestId('study-panel')).toBeVisible();
        return course;
    }

    it('keeps owners in preview across chapters and back to Contents, even with an edit link', async () => {
        const id = 'student.preview';
        const [first, second] = courseBook({ ...memberCourse, id }).chapters[0].items;
        const preview = `/study/course/MEMBER/${id}/manage?tab=profile`;
        mocks.searchParams = new URLSearchParams({ preview, item: first.key, edit: '1' });
        const course = await openMemberReader(id);
        expect(screen.queryByRole('button', { name: 'Edit chapter' })).toBeNull();
        expect(screen.queryByTestId('study-browse-notice')).toBeNull();
        expect(screen.queryByTestId('study-mark-done')).toBeNull();
        expect(screen.queryByTestId('study-start-timer')).toBeNull();
        fireEvent.click(screen.getByTestId('study-next'));
        expect(mocks.searchParams.get('item')).toBe(second.key);
        expect(mocks.searchParams.get('preview')).toBe(preview);
        const href = new URL(
            screen.getByRole<HTMLAnchorElement>('link', { name: course.name }).href,
        );
        expect(Object.fromEntries(href.searchParams)).toEqual({
            view: 'contents',
            resume: second.key,
            preview,
        });
        fireEvent.click(screen.getByRole('button', { name: 'Exit preview' }));
        expect(mocks.router.replace).toHaveBeenLastCalledWith(preview);
    });

    it.each([
        { edit: false, offersRead: true },
        { edit: true, offersRead: true },
        { edit: false, offersRead: false },
        { edit: true, offersRead: false },
    ])(
        'returns to Book after editing (saved $edit, Read available $offersRead)',
        async ({ edit, offersRead }) => {
            await openMemberReader(`student.book-${edit}-${offersRead}`, {
                defaultMode: 'book',
                offeredModes: offersRead ? ['read'] : [],
            });
            expect(screen.getByRole('button', { name: 'Book settings' })).toBeVisible();
            fireEvent.click(pencil());
            const title = await titleField();
            if (edit) {
                fireEvent.change(title, { target: { value: 'Renamed' } });
                fireEvent.blur(title);
            }
            await finish();
            await screen.findByRole('button', { name: 'Edit chapter' });
            expect(screen.queryByRole('button', { name: 'Book settings' })).toBeInTheDocument();
            expect(mocks.setCourse).toHaveBeenCalledTimes(edit ? 1 : 0);
            if (offersRead) {
                expect(screen.getByTestId('study-mode-book')).toHaveAttribute(
                    'aria-pressed',
                    'true',
                );
            } else {
                expect(screen.queryByTestId('study-mode-switch')).toBeNull();
            }
        },
    );

    it.each(['solve', 'memorize', 'lesson'])(
        'returns to the default %s mode after editing in Read',
        async (mode) => {
            await openMemberReader(`student.practice-${mode}`, { defaultMode: mode });
            const pressed = (kind: string) =>
                expect(screen.getByTestId(`study-mode-${kind}`)).toHaveAttribute(
                    'aria-pressed',
                    'true',
                );
            pressed(mode);
            fireEvent.click(screen.getByTestId('study-mode-read'));
            pressed('read');
            fireEvent.click(pencil());
            await titleField();
            await finish();
            await screen.findByRole('button', { name: 'Edit chapter' });
            pressed(mode);
            expect(mocks.setCourse).not.toHaveBeenCalled();
        },
    );

    it('shows the saved practice chapter before reopening the annotated copy', async () => {
        const course = { ...memberCourse, defaultMode: 'solve' };
        mocks.getCourse.mockResolvedValue({ data: { course } });
        const copyPgn = '1. d4 { My note } *';
        readyOn(mapping, { course, copyPgn, mode: { kind: 'solve', playBothSides: false } });
        expect(mocks.solvePgn).toHaveBeenLastCalledWith(copyPgn);
        fireEvent.click(pencil());
        await titleField();
        await finish();
        const openCopy = await screen.findByRole('button', { name: 'Open your copy' });
        const saved = mocks.showSavedChapter.mock.lastCall?.[0];
        expect(saved?.pgn).toContain('1. ');
        expect(mocks.solvePgn).toHaveBeenLastCalledWith(saved?.pgn);
        fireEvent.click(openCopy);
        expect(mocks.solvePgn).toHaveBeenLastCalledWith(copyPgn);
    });

    it('leaves the Reader when the course disappears from the store', async () => {
        const course = await openMemberReader('student.drop-clean');
        const missing = Object.assign(new Error('Course not found'), {
            isAxiosError: true,
            response: { status: 404 },
        });
        mocks.getCourse.mockRejectedValue(missing);
        await act(async () => {
            await expect(courseStore.refresh({ getCourse: mocks.getCourse }, course)).rejects.toBe(
                missing,
            );
        });
        expect(await screen.findByText('Error: Course not found')).toBeVisible();
        expect(screen.queryByTestId('study-catalog')).toBeNull();
    });

    it('warns before navigation and preserves edits when a save reports a deleted course', async () => {
        window.history.replaceState(null, '', '/study/course/MEMBER/student.drop-dirty');
        await openMemberReader('student.drop-dirty');
        fireEvent.click(pencil());
        await titleField();
        const missing = { isAxiosError: true, response: { status: 404 } };
        mocks.getCourse.mockRejectedValue(missing);
        mocks.setCourse.mockRejectedValue(missing);
        const title = await rename('Local name');
        fireEvent.click(screen.getAllByTestId('study-item')[1]);
        await answer('Save');
        expect(await screen.findByText('This course no longer exists')).toBeVisible();
        expect(title).toHaveValue('Local name');
        expect(screen.getAllByTestId('study-item')[0]).toHaveClass('Mui-selected');
        expect(mocks.guard).toHaveBeenLastCalledWith(true);
        const gamesLink = screen.getByRole('link', { name: 'My games' });
        const nativeClick = vi.fn((event: MouseEvent) => event.preventDefault());
        gamesLink.addEventListener('click', nativeClick);
        fireEvent.click(gamesLink, { ctrlKey: true });
        fireEvent.click(gamesLink, { button: 1 });
        expect(nativeClick).toHaveBeenCalledTimes(2);
        expect(mocks.router.push).not.toHaveBeenCalled();
        expect(fireEvent.click(gamesLink)).toBe(false);
        expect(mocks.router.push).toHaveBeenCalledWith('/games');
    });

    it('selects the requested chapter or leaves while the course is still opening', async () => {
        mocks.getCourse.mockReturnValue(new Promise(() => undefined));
        readyOn(mapping, { course: memberCourse });
        fireEvent.click(pencil());
        expect(screen.getByTestId('loading')).toBeVisible();
        fireEvent.click(screen.getAllByTestId('study-item')[1]);
        await waitFor(() =>
            expect(screen.getAllByTestId('study-item')[1]).toHaveClass('Mui-selected'),
        );
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(pencil()).toBeVisible();
    });

    it('opens a management link directly for a Dojo admin', async () => {
        mocks.user.isAdmin = true;
        mocks.getCourse.mockResolvedValue({ data: { course: dojoCourse } });
        const key = courseBook(dojoCourse).chapters[0].items[0].key;
        mocks.searchParams = new URLSearchParams({ item: key, edit: '1' });
        readyOn(mapping, { course: dojoCourse });
        expect(await titleField()).toHaveValue('Problem 307');
        expect(mocks.setStudyBoardMounted).not.toHaveBeenCalled();
    });

    it('opens the editor during a lesson', async () => {
        readyOn(mapping, {
            course: memberCourse,
            lesson: { side: 'white', pgn: '{Start here.} 1. e4 e5 *' },
        });
        expect(await screen.findByRole('button', { name: 'Start lesson' })).toBeVisible();
        expect(mocks.setStudyBoardMounted).toHaveBeenLastCalledWith(true);
        fireEvent.click(pencil());
        expect(await titleField()).toHaveValue('Problem 307');
        expect(mocks.setStudyBoardMounted).toHaveBeenLastCalledWith(false);
    });

    it('ignores edit links for readers without edit access', () => {
        const key = courseBook(dojoCourse).chapters[0].items[0].key;
        mocks.searchParams = new URLSearchParams({ item: key, edit: '1' });
        readyOn(mapping, { course: dojoCourse });
        expect(screen.getByTestId('study-panel')).toBeVisible();
        expect(screen.queryByRole('button', { name: /edit/i })).toBeNull();
    });

    it('never edits a different chapter when the linked chapter is missing', () => {
        mocks.searchParams = new URLSearchParams({ item: 'removed', edit: '1' });
        readyOn(mapping, { course: memberCourse });
        expect(screen.getByTestId('study-panel')).toBeVisible();
        expect(pencil()).toBeVisible();
    });
});

describe('StudyPage: a malformed PGN', () => {
    beforeEach(() => {
        mocks.useStudy.mockReset();
    });

    afterEach(() => {
        cleanup();
    });

    it('shows the PGN error in place of the board and lets the member switch chapters', async () => {
        const bad = { ...first, pgn: '[Event "A"]\n\n1. e4 (1. d4 e5 *' };
        const session = {
            task: { id: 'task-1', name: 'Games', counts: { '1500-1600': 10 }, startCount: 0 },
            cohort: '1500-1600',
            currentCount: 0,
            totalCount: 10,
            mapping: { mapped: false, startCount: 0, unit: '' },
            done: new Set<string>(),
            historyStatus: 'complete' as const,
            timer: { kind: 'attached', pausedBy: 'nobody' },
            markItemDone: vi.fn().mockResolvedValue(undefined),
            undoMark: vi.fn().mockResolvedValue(undefined),
            canUndo: false,
        } as unknown as StudySessionState;
        mocks.useStudy.mockImplementation(() => {
            const [current, setCurrent] = useState<CanonicalItem>(bad);
            return {
                status: 'ready',
                setStudyBoardMounted: mocks.setStudyBoardMounted,
                session,
                book: { title: 'Games', chapters: [{ name: 'Games', items: [bad, second] }] },
                current,
                select: (item: CanonicalItem) => {
                    setCurrent(item);
                    return true;
                },
                setMode: () => true,
                workedOn: new Set(),
                pendingEdits: false,
                onBoardUnsaved: vi.fn(),
                copyRequest: idle,
                board: {
                    key: `${current.key}:read`,
                    pgn: current.pgn,
                    latestPgn: () => current.pgn,
                    mode: { kind: 'read' },
                    orientation: 'white',
                    context: {},
                    disableExport: true,
                },
                onBoardInitialize: vi.fn(),
            };
        });
        renderWithIntl(
            <ThemeProvider theme={theme}>
                <TimerContext.Provider value={timer}>
                    <StudyPage source={TASK} />
                </TimerContext.Provider>
            </ThemeProvider>,
        );
        await screen.findByText('Invalid PGN');
        expect(screen.queryByTestId('study-panel')).toBeNull();
        const rows = screen.getAllByTestId('study-item');
        expect(rows).toHaveLength(2);

        fireEvent.click(rows[1]);
        const panel = await screen.findByTestId('study-panel');
        expect(within(panel).getByRole('region', { name: 'Problem 308' })).toBeVisible();
        expect(screen.queryByText('Invalid PGN')).toBeNull();
    });
});

describe('StudyPage: the catalog header', () => {
    beforeEach(() => {
        mocks.useStudy.mockReset();
    });

    afterEach(() => {
        cleanup();
    });

    it('shows the workbook unit only when chapters map to progress counts', async () => {
        readyOn({ mapped: true, startCount: 0, unit: 'problems' });
        const mapped = await screen.findByTestId('study-catalog-progress');
        expect(mapped.textContent).toBe('0 of 2 problems');
        cleanup();

        readyOn({ mapped: false, startCount: 30, unit: 'pages' });
        const unmapped = await screen.findByTestId('study-catalog-progress');
        expect(unmapped.textContent).toBe('0 of 2 studied');
    });
});

describe('StudyPage completion in Read mode', () => {
    beforeEach(() => {
        mocks.useStudy.mockReset();
    });

    afterEach(() => {
        cleanup();
    });

    it('marks a page once without a dialog when the member clicks Done twice', async () => {
        const session = readyOn({ mapped: false, startCount: 30, unit: 'pages' });
        const done = await screen.findByTestId('study-mark-done');
        fireEvent.click(done);
        fireEvent.click(done);
        await waitFor(() => expect(session.markItemDone).toHaveBeenCalledTimes(1));
        expect(vi.mocked(session.markItemDone).mock.calls).toEqual([[first, { stop: true }]]);
        expect(screen.queryByRole('dialog')).toBeNull();
    });
});

describe('StudyPage puzzle completion', () => {
    beforeEach(() => {
        mocks.useStudy.mockReset();
    });

    afterEach(() => {
        cleanup();
    });

    it('marks a solved puzzle once and leaves the clock running', async () => {
        const session = readyOn(
            { mapped: true, startCount: 0, unit: 'problems' },
            { mode: { kind: 'solve', playBothSides: false } },
        );
        const solved = await screen.findByTestId('solve-complete');
        fireEvent.click(solved);
        fireEvent.click(solved);
        await waitFor(() => expect(session.markItemDone).toHaveBeenCalledTimes(1));
        expect(vi.mocked(session.markItemDone).mock.calls).toEqual([[first, undefined]]);
    });
});

describe('StudyPage engine in Read mode', () => {
    beforeEach(() => {
        mocks.useStudy.mockReset();
        mocks.board.mockReset();
    });

    afterEach(() => {
        cleanup();
    });

    it('keeps the engine off until the member turns it on below the board', async () => {
        readyOn({ mapped: true, startCount: 0, unit: 'problems' });
        const toggle = await screen.findByTestId('study-engine-toggle');
        expect(mocks.board).toHaveBeenLastCalledWith({ enabled: false, disableEngine: undefined });
        expect(toggle).toHaveAttribute('aria-pressed', 'false');

        fireEvent.click(toggle);
        await waitFor(() =>
            expect(mocks.board).toHaveBeenLastCalledWith({
                enabled: true,
                disableEngine: undefined,
            }),
        );
        expect(screen.getByTestId('study-engine-toggle')).toHaveAttribute('aria-pressed', 'true');
    });
});

describe('StudyPage board PGN', () => {
    beforeEach(() => {
        mocks.useStudy.mockReset();
        mocks.boardPgn.mockReset();
        mocks.solvePgn.mockReset();
    });

    afterEach(() => {
        cleanup();
    });

    it('loads the latest PGN on mount and keeps it until the board remounts', async () => {
        const latestPgn = vi.fn(() => '[Event "A"]\n\n1. e4 *');
        const session = {
            task: { id: 'task-1', name: 'Games', counts: { '1500-1600': 10 }, startCount: 0 },
            cohort: '1500-1600',
            currentCount: 0,
            totalCount: 10,
            mapping: { mapped: false, startCount: 0, unit: '' },
            done: new Set<string>(),
            historyStatus: 'complete' as const,
            timer: { kind: 'attached', pausedBy: 'nobody' },
            markItemDone: vi.fn().mockResolvedValue(undefined),
            undoMark: vi.fn().mockResolvedValue(undefined),
            canUndo: false,
        } as unknown as StudySessionState;
        // Switching modes must remount the board as it does on the page.
        mocks.useStudy.mockImplementation(() => {
            const [kind, setKind] = useState<StudyMode['kind']>('read');
            return {
                status: 'ready',
                setStudyBoardMounted: mocks.setStudyBoardMounted,
                session,
                book: { title: 'Games', chapters: [{ name: 'Games', items: [first, second] }] },
                current: first,
                select: () => true,
                setMode: (_item: StudyItem, next: StudyMode['kind']) => {
                    setKind(next);
                    return true;
                },
                workedOn: new Set(),
                pendingEdits: false,
                onBoardUnsaved: vi.fn(),
                copyRequest: idle,
                board: {
                    key: `k1:${kind}`,
                    pgn: '[Event "A"]\n\n*',
                    latestPgn,
                    mode: kind === 'read' ? { kind } : { kind, playBothSides: false },
                    orientation: 'white',
                    context: {},
                    disableExport: true,
                },
                onBoardInitialize: vi.fn(),
            };
        });
        renderWithIntl(
            <ThemeProvider theme={theme}>
                <TimerContext.Provider value={timer}>
                    <StudyPage source={TASK} />
                </TimerContext.Provider>
            </ThemeProvider>,
        );
        await screen.findByTestId('study-engine-toggle');
        expect(mocks.boardPgn).toHaveBeenLastCalledWith('[Event "A"]\n\n1. e4 *');

        latestPgn.mockReturnValue('[Event "A"]\n\n1. e4 e5 *');
        fireEvent.click(screen.getByTestId('study-engine-toggle'));
        await waitFor(() => expect(mocks.boardPgn).toHaveBeenCalledTimes(2));
        expect(mocks.boardPgn).toHaveBeenLastCalledWith('[Event "A"]\n\n1. e4 *');

        fireEvent.click(screen.getByTestId('study-mode-solve'));
        await waitFor(() =>
            expect(mocks.solvePgn).toHaveBeenLastCalledWith('[Event "A"]\n\n1. e4 e5 *'),
        );

        latestPgn.mockReturnValue('[Event "A"]\n\n1. e4 e5 2. Nf3 *');
        fireEvent.click(screen.getByTestId('study-mode-read'));
        await waitFor(() =>
            expect(mocks.boardPgn).toHaveBeenLastCalledWith('[Event "A"]\n\n1. e4 e5 2. Nf3 *'),
        );
    });

    it.each([
        {
            puzzle: '[Event "Mate in one"]\n[FEN "r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1"]\n[SetUp "1"]\n\n1... Ra1# *',
            side: 'both',
        },
        { puzzle: '1. d4 d5 2. c4 e6 *', side: 'black' },
    ])('prompts for Black on mount playing $side', async ({ puzzle, side }) => {
        const session = {
            timer: { kind: 'attached', pausedBy: 'nobody' },
            task: { id: 'task-1', name: 'Puzzles', counts: { '1500-1600': 10 }, startCount: 0 },
            cohort: '1500-1600',
            currentCount: 0,
            totalCount: 10,
            mapping: { mapped: false, startCount: 0, unit: '' },
            done: new Set<string>(),
            historyStatus: 'complete' as const,
            markItemDone: vi.fn().mockResolvedValue(undefined),
            undoMark: vi.fn().mockResolvedValue(undefined),
            canUndo: false,
        } as unknown as StudySessionState;
        mocks.useStudy.mockReturnValue({
            status: 'ready',
            setStudyBoardMounted: mocks.setStudyBoardMounted,
            session,
            book: { title: 'Puzzles', chapters: [{ name: 'Puzzles', items: [first] }] },
            current: first,
            select: () => true,
            setMode: () => true,
            workedOn: new Set(),
            pendingEdits: false,
            onBoardUnsaved: vi.fn(),
            copyRequest: idle,
            board: {
                key: 'k1:solve',
                pgn: puzzle,
                latestPgn: () => puzzle,
                mode: { kind: 'solve', playBothSides: side === 'both' },
                orientation: side === 'both' ? 'white' : 'black',
                context: {},
                disableExport: true,
            },
            onBoardInitialize: vi.fn(),
        });
        renderWithIntl(
            <ThemeProvider theme={theme}>
                <TimerContext.Provider value={timer}>
                    <StudyPage source={TASK} />
                </TimerContext.Provider>
            </ThemeProvider>,
        );
        expect(screen.getByTestId('solve-complete')).toHaveAttribute('data-side', side);
        expect(await screen.findByText('Black to move')).toBeTruthy();
        expect(mocks.solvePgn).toHaveBeenLastCalledWith(puzzle);
    });
});

describe('StudyPage mode selection', () => {
    afterEach(cleanup);
    const [section] = polgarPart1.chapters ?? [];
    const course = {
        ...polgarPart1,
        chapters: [{ ...section, modules: section.modules.slice(0, 3) }],
    };
    const mapping = { mapped: false, startCount: 0, unit: '' };
    const pgn =
        '[Event "Position"]\n[FEN "r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 22"]\n[SetUp "1"]\n\n22... Ra1# *';

    it('reads, marks and leaves a chapter through the same mode switch in Book', async () => {
        const session = readyOn(mapping, {
            course: { ...course, defaultMode: 'read', offeredModes: ['solve', 'book'] },
            copyPgn: '1. e4 {Pressure on the centre.} e5 *',
        });
        const book = () => screen.getByRole('button', { name: 'Book' });
        const read = () => screen.getByTestId('study-mode-read');
        const settings = () => screen.queryByRole('button', { name: 'Book settings' });
        const panel = () => within(screen.getByTestId('study-panel'));
        expect(settings()).toBeNull();
        expect(panel().queryByText('Problem 307')).toBeNull();
        expect(panel().getByRole('region', { name: 'Problem 307' })).toBeVisible();
        expect(screen.getAllByTestId('study-item')[0]).toHaveTextContent('Problem 307');
        fireEvent.click(book());
        expect(settings()).toBeVisible();
        expect(panel().queryByText('Problem 307')).toBeNull();
        expect(panel().getByRole('region', { name: 'Problem 307' })).toBeVisible();
        expect(book()).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByText('Pressure on the centre.')).toBeVisible();
        expect(screen.queryByTestId('pgn-text')).toBeNull();
        fireEvent.click(screen.getByTestId('study-start-timer'));
        expect(timer.onStart).toHaveBeenCalledWith('task-1');
        fireEvent.click(screen.getByTestId('study-mark-done'));
        await waitFor(() => expect(session.markItemDone).toHaveBeenCalledOnce());
        session.canUndo = true;
        fireEvent.click(screen.getByTestId('study-mode-solve'));
        expect(screen.getByTestId('study-solve-card')).toBeVisible();
        expect(panel().getByText('Problem 307')).toBeVisible();
        expect(settings()).toBeNull();
        fireEvent.click(book());
        fireEvent.click(screen.getByTestId('study-undo-mark'));
        await waitFor(() => expect(session.undoMark).toHaveBeenCalledOnce());
        fireEvent.click(read());
        expect(screen.getByTestId('pgn-text')).toBeVisible();
        expect(read()).toHaveAttribute('aria-pressed', 'true');
        fireEvent.click(book());
        fireEvent.click(screen.getByTestId('study-mark-next'));
        expect(panel().getByRole('region', { name: 'Problem 308' })).toBeVisible();
        expect(panel().queryByText('Problem 308')).toBeNull();
    });

    it.each([
        { screenMode: 'native', preview: false },
        { screenMode: 'focus', preview: false },
        { screenMode: 'native', preview: true },
        { screenMode: 'focus', preview: true },
    ])(
        'keeps the $screenMode fullscreen reader across chapter changes (preview $preview)',
        async ({ screenMode, preview }) => {
            if (preview) {
                mocks.searchParams.set('preview', PREVIEW_RETURN);
                onTestFinished(() => mocks.searchParams.delete('preview'));
            }
            readyOn(mapping, {
                course: { ...course, offeredModes: ['book'] },
                copyPgn: '1. e4 e5 *',
            });
            fireEvent.click(screen.getByTestId('study-mode-book'));
            const toggle = screen.getByRole('button', { name: 'Full screen' });
            const dialog = toggle.closest('dialog');
            const reader = dialog?.firstElementChild;
            if (!dialog || !reader) throw new Error('Missing Book reader');
            if (screenMode === 'native') {
                Object.defineProperty(document, 'fullscreenEnabled', {
                    configurable: true,
                    value: true,
                });
                Object.defineProperty(reader, 'requestFullscreen', {
                    value: () => {
                        Object.defineProperty(document, 'fullscreenElement', {
                            configurable: true,
                            value: reader,
                        });
                        document.dispatchEvent(new Event('fullscreenchange'));
                        return Promise.resolve();
                    },
                });
            } else {
                dialog.close = () => {
                    dialog.open = false;
                };
                dialog.showModal = () => {
                    dialog.open = true;
                };
            }
            try {
                fireEvent.click(toggle);
                await screen.findByRole('button', { name: 'Exit full screen' });
                for (const [control, chapter] of [
                    ['study-next', 'Problem 308'],
                    ['study-prev', 'Problem 307'],
                ]) {
                    fireEvent.click(screen.getByTestId(control));
                    const panel = within(screen.getByTestId('study-panel'));
                    expect(panel.getByRole('region', { name: chapter })).toBeVisible();
                    expect(panel.queryByText(chapter)).toBeNull();
                    expect(reader).toContainElement(screen.getByTestId('study-panel'));
                    expect(screen.getByRole('button', { name: 'Exit full screen' })).toBeVisible();
                }
                fireEvent.click(screen.getAllByTestId('study-item')[2]);
                const panel = within(screen.getByTestId('study-panel'));
                expect(panel.getByRole('region', { name: 'Problem 309' })).toBeVisible();
                expect(panel.queryByText('Problem 309')).toBeNull();
                expect(reader).toContainElement(
                    screen.getByRole('button', { name: 'Exit full screen' }),
                );
                if (preview) {
                    const exit = screen.getByRole('button', { name: 'Exit preview' });
                    expect(reader).toContainElement(exit);
                    fireEvent.click(exit);
                    expect(mocks.router.replace).toHaveBeenLastCalledWith(PREVIEW_RETURN);
                }
            } finally {
                Reflect.deleteProperty(document, 'fullscreenEnabled');
                Reflect.deleteProperty(document, 'fullscreenElement');
            }
        },
    );

    function openBookSettings() {
        fireEvent.click(screen.getByTestId('study-mode-book'));
        fireEvent.click(screen.getByRole('button', { name: 'Book settings' }));
        return within(screen.getByRole('dialog', { name: 'Book settings' }));
    }

    function resize(width: number) {
        act(() => happyDOM.setViewport({ width }));
    }

    function startBook(width: number) {
        const original = window.innerWidth;
        onTestFinished(() => {
            happyDOM.setViewport({ width: original });
            localStorage.removeItem('study.bookSettings');
            localStorage.removeItem('study.bookSettings:student');
        });
        resize(width);
        readyOn(mapping, {
            course: { ...course, defaultMode: 'read', offeredModes: ['book'] },
            copyPgn: '1. e4 e5 *',
        });
        return openBookSettings();
    }

    it('adapts Book text size to the viewport even after other settings change', () => {
        const menu = startBook(390);
        const slider = menu.getByRole('slider', { name: 'Text size' });
        const article = screen.getByRole('article', { hidden: true });
        expect(slider).toHaveValue('16');
        fireEvent.click(menu.getByText('Compact'));
        for (const [width, size] of [
            [768, 18],
            [1536, 18],
            [1920, 20],
            [2560, 24],
            [390, 16],
        ]) {
            resize(width);
            expect(slider).toHaveValue(String(size));
            expect(menu.getByText(`${size} px`)).toBeVisible();
            expect(getComputedStyle(article).fontSize).toBe(`${size}px`);
        }
    });

    it('keeps the saved Book text size until Reset restores automatic sizing', () => {
        localStorage.setItem(
            'study.bookSettings',
            JSON.stringify({ size: 16, spacing: 'compact', width: 'standard' }),
        );
        const menu = startBook(1920);
        const slider = menu.getByRole('slider', { name: 'Text size' });
        expect(slider).toHaveValue('16');
        expect(slider).toHaveAttribute('min', '12');
        expect(slider).toHaveAttribute('max', '32');
        fireEvent.change(slider, { target: { value: '27' } });
        expect(menu.getByText('27 px')).toBeVisible();
        fireEvent.keyDown(slider, { key: 'Escape' });
        fireEvent.click(screen.getByTestId('study-mode-read'));
        const reopened = openBookSettings();
        resize(2560);
        const reopenedSlider = reopened.getByRole('slider', { name: 'Text size' });
        expect(reopenedSlider).toHaveValue('27');
        fireEvent.click(reopened.getByText('Reset'));
        expect(reopenedSlider).toHaveValue('24');
        resize(1536);
        expect(reopenedSlider).toHaveValue('18');
    });

    const bookFontFamily = () =>
        getComputedStyle(screen.getByRole('article', { hidden: true })).fontFamily;

    it.each([
        { saved: 'nothing', font: undefined, selected: 'literata' },
        { saved: 'no font', font: {}, selected: 'literata' },
        { saved: 'the former default', font: { font: 'default' }, selected: 'literata' },
        { saved: 'an unknown font', font: { font: 'papyrus' }, selected: 'literata' },
        { saved: 'Source Serif 4', font: { font: 'sourceSerif4' }, selected: 'sourceSerif4' },
        { saved: 'Literata', font: { font: 'literata' }, selected: 'literata' },
    ])('reads the Book font as $selected with $saved stored', ({ font, selected }) => {
        const original = window.innerWidth;
        onTestFinished(() => {
            happyDOM.setViewport({ width: original });
            localStorage.removeItem('study.bookSettings');
            localStorage.removeItem('study.bookSettings:student');
        });
        resize(1536);
        const saved = { size: 21, spacing: 'compact' };
        if (font) {
            // Older versions also saved the page width.
            localStorage.setItem(
                'study.bookSettings',
                JSON.stringify({ ...saved, width: 'narrow', ...font }),
            );
        }
        const { result } = renderHook(() => useBookSettings(), {
            wrapper: ({ children }) => <ThemeProvider theme={theme}>{children}</ThemeProvider>,
        });
        const [settings, , size] = result.current;
        expect(bookTypography(settings)).toEqual({
            font: selected,
            spacing: font ? 'compact' : 'regular',
        });
        expect(size).toBe(font ? 21 : 18);
    });

    it('changes the Book font and restores Literata on Reset', () => {
        const menu = startBook(1536);
        const choice = (name: string) => menu.getByRole('button', { name });
        expect(choice('Literata')).toHaveAttribute('aria-pressed', 'true');
        expect(bookFontFamily()).toContain('Literata');
        fireEvent.click(choice('Source Serif 4'));
        expect(choice('Source Serif 4')).toHaveAttribute('aria-pressed', 'true');
        expect(bookFontFamily()).toContain('Source Serif 4');
        fireEvent.click(choice('Roboto'));
        expect(choice('Roboto')).toHaveAttribute('aria-pressed', 'true');
        expect(bookFontFamily()).not.toContain('Reader');
        expect(localStorage.getItem('study.bookSettings:student')).toContain('"font":"roboto"');
        expect(localStorage.getItem('study.bookSettings')).toBeNull();
        fireEvent.click(choice('Reset'));
        expect(choice('Literata')).toHaveAttribute('aria-pressed', 'true');
        expect(choice('Roboto')).toHaveAttribute('aria-pressed', 'false');
        expect(bookFontFamily()).toContain('Literata');
    });

    it('shares the font and line spacing between Read and Book but not the text size', () => {
        onTestFinished(() => localStorage.removeItem('study.readerTextSize:student'));
        const book = startBook(1536);
        fireEvent.click(book.getByRole('button', { name: 'Source Serif 4' }));
        fireEvent.change(book.getByRole('slider', { name: 'Text size' }), {
            target: { value: '27' },
        });
        fireEvent.keyDown(book.getByRole('slider', { name: 'Text size' }), { key: 'Escape' });

        fireEvent.click(screen.getByTestId('study-mode-read'));
        fireEvent.click(screen.getByTestId('study-text-settings'));
        const read = within(screen.getByRole('dialog', { name: 'Settings' }));
        expect(read.getByRole('button', { name: 'Source Serif 4' })).toHaveAttribute(
            'aria-pressed',
            'true',
        );
        const readSize = read.getByRole('slider', { name: 'Text size' });
        expect(readSize).toHaveValue('18');
        fireEvent.click(read.getByRole('button', { name: 'Loose' }));
        fireEvent.change(readSize, { target: { value: '14' } });
        fireEvent.keyDown(readSize, { key: 'Escape' });

        const reopened = openBookSettings();
        expect(reopened.getByRole('button', { name: 'Loose' })).toHaveAttribute(
            'aria-pressed',
            'true',
        );
        expect(reopened.getByRole('slider', { name: 'Text size' })).toHaveValue('27');
        const article = getComputedStyle(screen.getByRole('article', { hidden: true }));
        expect(article.fontFamily).toContain('Source Serif 4');
        expect(article.lineHeight).toBe('2.1');
        expect(article.fontSize).toBe('27px');
    });

    it('shows the lesson line and enables Done in Book before practice when Read is off', async () => {
        readyOn(mapping, {
            course: { ...course, defaultMode: 'lesson', offeredModes: ['book'] },
            lesson: { side: 'black', pgn: '[Event "Intro"]\n\n{Welcome} 1. e4 *' },
        });
        expect(screen.getByText('Welcome')).toBeVisible();
        fireEvent.click(screen.getByTestId('study-mode-book'));
        expect(screen.getByRole('button', { name: '1. e4' })).toBeVisible();
        expect(screen.getByTestId('study-mark-done')).toBeEnabled();
        expect(screen.queryByTestId('study-mode-read')).toBeNull();
        fireEvent.click(screen.getByTestId('study-mode-lesson'));
        await startLesson();
        expect(await screen.findByText('Lesson complete')).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Open in Read' })).toBeNull();
    });

    it('opens Solve, Memorize and Lesson in the same chapter', () => {
        const line = '1. e4 e5 *';
        const tags = '[StudyMode "read"]\n[StudyAllowedModes "solve,memorize,lesson,book"]';
        const modules = [{ ...section.modules[0], pgns: [`${tags}\n\n${line}`] }];
        const chapters = [{ ...section, modules }];
        readyOn(mapping, { course: { ...course, chapters }, copyPgn: line });
        const choose = (mode: string) => {
            fireEvent.click(screen.getByTestId(`study-mode-${mode}`));
            expect(screen.getByTestId(`study-mode-${mode}`)).toHaveAttribute(
                'aria-pressed',
                'true',
            );
        };
        choose('memorize');
        expect(screen.getByText('Play both sides of the game from memory.')).toBeVisible();
        choose('solve');
        expect(screen.queryByText('Play both sides of the game from memory.')).toBeNull();
        expect(screen.getByTestId('study-solve-card')).toBeVisible();
        choose('lesson');
        expect(screen.getByTestId('lesson-board')).toBeVisible();
        expect(screen.queryByTestId('study-solve-card')).toBeNull();
        choose('read');
        expect(screen.getByTestId('pgn-text')).toBeVisible();
    });

    it('offers no mode switch in a read-only game collection', async () => {
        readyOn(mapping, {
            course: { ...course, defaultMode: 'read', offeredModes: ['read'] },
        });
        expect(await screen.findByTestId('pgn-text')).toBeVisible();
        expect(screen.queryByTestId('study-mode-switch')).toBeNull();
    });

    it.each([
        { owner: 'student', isAdmin: false },
        { owner: 'author', isAdmin: true },
    ])(
        'lets the creator or admin copy a practice-only chapter before solving (%o)',
        async ({ owner, isAdmin }) => {
            mocks.user.isAdmin = isAdmin;
            const writeText = vi.fn().mockResolvedValue(undefined);
            Object.defineProperty(navigator, 'clipboard', {
                configurable: true,
                value: { writeText },
            });
            try {
                readyOn(mapping, {
                    course: { ...course, owner, defaultMode: 'solve', offeredModes: [] },
                    mode: { kind: 'solve', playBothSides: false },
                    copyPgn: pgn,
                    exportAllowed: true,
                });
                fireEvent.click(await screen.findByRole('button', { name: 'Copy PGN' }));
                expect(writeText).toHaveBeenCalledWith(pgn);
                expect(await screen.findByText('Copied!')).toBeVisible();
            } finally {
                mocks.user.isAdmin = false;
            }
        },
    );

    it.each(['solve', 'give up'] as const)(
        'reveals the solution within Solve after the student chooses to %s',
        async (action) => {
            const session = readyOn(mapping, {
                course: { ...course, defaultMode: 'solve', offeredModes: [] },
                mode: { kind: 'solve', playBothSides: false },
                copyPgn: pgn,
                exportAllowed: true,
            });
            expect(await screen.findByTestId('study-solve-card')).toBeVisible();
            expect(screen.queryByTestId('study-mode-switch')).toBeNull();
            expect(screen.queryByRole('button', { name: 'Show solution' })).toBeNull();
            expect(screen.queryByText(/Ra1#/)).toBeNull();
            expect(screen.queryByRole('button', { name: 'Copy PGN' })).toBeNull();
            fireEvent.click(
                action === 'solve'
                    ? screen.getByTestId('solve-complete')
                    : screen.getByRole('button', { name: 'Give up' }),
            );
            expect(screen.getByRole('button', { name: 'Copy PGN' })).toBeVisible();
            fireEvent.click(screen.getByRole('button', { name: 'Show solution' }));
            expect(screen.getByText('22... Ra1#')).toBeVisible();
            expect(screen.queryByTestId('pgn-text')).toBeNull();
            expect(session.markItemDone).toHaveBeenCalledTimes(action === 'solve' ? 1 : 0);
            if (action === 'give up') expect(screen.getByTestId('study-mark-done')).toBeDisabled();
        },
    );

    it('shows the solution in Read when the chapter starts in Read', async () => {
        readyOn(mapping, {
            course: { ...course, defaultMode: 'read', offeredModes: ['solve'] },
            copyPgn: pgn,
        });
        fireEvent.click(await screen.findByTestId('study-mode-solve'));
        fireEvent.click(await screen.findByTestId('study-show-solution'));
        expect(await screen.findByTestId('pgn-text')).toBeVisible();
    });

    it.each([true, false])(
        'keeps the lesson playable and respects the export setting (%s) after completion',
        async (exportAllowed) => {
            readyOn(mapping, {
                course: { ...course, defaultMode: 'lesson', offeredModes: ['solve'] },
                lesson: { side: 'black', pgn: '[Event "Intro"]\n\n{Welcome} 1. e4 *' },
                exportAllowed,
            });
            expect(screen.getByText('Welcome')).toBeVisible();
            expect(screen.queryByRole('button', { name: 'Copy PGN' })).toBeNull();
            await startLesson();
            expect(await screen.findByText('Lesson complete')).toBeVisible();
            expect(Boolean(screen.queryByRole('button', { name: 'Copy PGN' }))).toBe(exportAllowed);
            expect(screen.queryByTestId('study-mode-switch')).toBeNull();
            expect(screen.queryByRole('button', { name: 'Open in Read' })).toBeNull();
        },
    );
});

describe('StudyPage: playing a lesson', () => {
    afterEach(() => {
        cleanup();
        localStorage.clear();
    });
    const mapping = { mapped: false, startCount: 0, unit: '' };
    const space = { key: ' ', code: 'Space' };
    const button = (name: string) => screen.getByRole('button', { name });
    const expectNoButton = (name: string) =>
        expect(screen.queryByRole('button', { name })).toBeNull();
    const expectNoText = (text: string) => expect(screen.queryByText(text)).toBeNull();
    const studentTurn = () => screen.findByRole('button', { name: 'Show the move' });
    function spaceDown(target = document.body, options?: KeyboardEventInit) {
        const event = new KeyboardEvent('keydown', {
            ...space,
            bubbles: true,
            cancelable: true,
            ...options,
        });
        fireEvent(target, event);
        return event;
    }

    function ground() {
        const result = vi.mocked(Chessground).mock.results.at(-1);
        if (result?.type !== 'return') throw new Error('Chessground did not mount');
        return result.value.state;
    }
    function move(from: Key, to: Key) {
        act(() => {
            ground().movable.events.after?.(from, to, { premove: false });
        });
    }

    it('shows only the current annotation and counts the lesson once across replays', async () => {
        const session = readyOn(mapping, {
            lesson: {
                side: 'white',
                pgn: '[Event "Training"]\n\n{Start here.} {[%cal Bg1f3]} 1. e4 {[%dojoHint Advance] Central space.} (1. d4 {Try the other pawn.}) e5 {Now develop.} {[%csl Re5]} 2. Nf3 {Well played.} *',
            },
        });
        await startLesson();
        // The hint must not reveal the first move.
        expect(await studentTurn()).toBeVisible();
        expect(screen.getByText('Start here.')).toBeVisible();
        expect(screen.getByText('Advance')).toBeVisible();
        expectNoText('White to move');
        expect(ground().movable.color).toBe('white');
        expect(ground().drawable.shapes).toEqual([{ orig: 'g1', dest: 'f3', brush: 'blue' }]);
        expect(ground().drawable.autoShapes).toEqual([]);
        expect(mocks.setStudyBoardMounted).toHaveBeenLastCalledWith(true);
        expect(screen.getByTestId('study-mark-done')).toBeDisabled();
        const expectMoveShown = () => {
            expect(screen.getByText('1. e4')).toBeVisible();
            expectNoText('Central space.');
            expect(ground().drawable.autoShapes).toEqual([
                { orig: 'e2', dest: 'e4', brush: 'green' },
            ]);
        };
        const expectMoveHidden = () => {
            expectNoText('1. e4');
            expectNoText('Central space.');
            expect(ground().drawable.autoShapes).toEqual([]);
        };
        expectMoveHidden();
        fireEvent.click(button('Hide hint'));
        expectNoText('Advance');
        fireEvent.click(button('Hint'));
        expect(screen.getByText('Advance')).toBeVisible();
        fireEvent.click(button('Show the move'));
        expectMoveShown();
        expectNoText('Advance');
        expect(ground().drawable.shapes).toEqual([{ orig: 'g1', dest: 'f3', brush: 'blue' }]);
        expect(ground().pieces.has('e2')).toBe(true);
        expect(ground().movable.color).toBe('white');
        fireEvent.click(button('Hide the move'));
        expectMoveHidden();
        expectNoText('Advance');
        fireEvent.click(button('Show the move'));
        fireEvent.click(button('Hint'));
        expect(screen.getByText('Advance')).toBeVisible();
        expectMoveHidden();
        fireEvent.click(button('Show the move'));
        expectMoveShown();

        move('d2', 'd4');
        expect(screen.getByText('Try the other pawn.')).toBeVisible();
        expectNoText('Start here.');
        expectNoText('Advance');
        expectMoveHidden();
        expect(ground().pieces.has('d4')).toBe(true);
        expect(ground().movable.color).toBeUndefined();
        fireEvent.click(button('Try again'));
        expect(ground().pieces.has('d2')).toBe(true);
        expect(screen.getByText('Start here.')).toBeVisible();
        expectNoText('Try the other pawn.');
        expectMoveHidden();
        expect(button('Show the move')).toHaveAttribute('aria-expanded', 'false');

        move('e2', 'e4');
        expect(screen.getByText('Central space.')).toBeVisible();
        expectNoText('Start here.');
        expect(ground().pieces.has('e5')).toBe(false);
        fireEvent.click(button('Continue'));
        expect(ground().pieces.has('e5')).toBe(true);
        expect(screen.getByText('Now develop.')).toBeVisible();
        expectNoText('Central space.');
        expect(ground().drawable.shapes).toEqual([{ orig: 'e5', brush: 'red' }]);
        expectNoButton('Continue');
        expectNoButton('Hint');
        expectNoButton('Hide hint');
        move('g1', 'f3');

        expect(await screen.findByText('Lesson complete')).toBeVisible();
        expect(screen.getByText('Well played.')).toBeVisible();
        expectNoText('Now develop.');
        expect(session.markItemDone).toHaveBeenCalledExactlyOnceWith(first, undefined);
        expect(button('Next chapter')).toBeEnabled();
        expect(button('Review lesson')).toBeEnabled();
        expectNoButton('Open in Read');
        fireEvent.click(button('Play again'));
        expect(screen.getByText('Start here.')).toBeVisible();
        expectNoText('Advance');
        await startLesson();
        expect(screen.getByText('Start here.')).toBeVisible();
        expect(button('Hide hint')).toBeVisible();
        expect(screen.getByText('Advance')).toBeVisible();
        expectMoveHidden();
        expect(ground().pieces.has('e2')).toBe(true);
        move('e2', 'e4');
        fireEvent.click(button('Continue'));
        move('g1', 'f3');
        expect(button('Play again')).toBeVisible();
        expect(session.markItemDone).toHaveBeenCalledTimes(1);
    });

    describe('when the student leaves and comes back', () => {
        const pgn =
            '1. e4 {[%dojoHint Advance] Central space.} e5 {Now develop.} 2. Nf3 {Well played.} Nc6 {Last word.} *';
        const visitRead = () => {
            fireEvent.click(screen.getByTestId('study-mode-read'));
            expect(screen.queryByTestId('study-lesson-card')).toBeNull();
            const buttons = screen.queryByTestId('study-mode-lesson');
            if (!buttons) throw new Error('No way back to the lesson');
            fireEvent.click(buttons);
        };
        const status = () => screen.getByTestId('study-lesson-card').dataset.status;
        const finish = () => {
            move('e2', 'e4');
            fireEvent.click(button('Continue'));
            move('g1', 'f3');
            fireEvent.click(button('Continue'));
            expect(screen.getByText('Lesson complete')).toBeVisible();
        };

        it('resumes an unfinished attempt with its question, hint and answers', async () => {
            const session = readyOn(mapping, { lesson: { side: 'white', pgn } });
            await studentTurn();
            fireEvent.click(button('Hide hint'));
            fireEvent.click(button('Show the move'));
            visitRead();
            expect(screen.getByTestId('study-lesson-solution')).toBeVisible();
            expect(button('Hint')).toBeVisible();

            move('e2', 'e4');
            visitRead();
            expect(screen.getByText('Central space.')).toBeVisible();
            fireEvent.click(button('Continue'));
            visitRead();
            expect(status()).toBe('turn');
            expect(screen.getByText('Now develop.')).toBeVisible();
            expect(button('Next Move')).toBeDisabled();
            expect(ground().pieces.has('e5')).toBe(true);

            fireEvent.click(button('Previous Move'));
            visitRead();
            expect(status()).toBe('review');
            expect(screen.getByText('Central space.')).toBeVisible();
            fireEvent.click(button('Back to lesson'));
            move('g1', 'f3');
            fireEvent.click(button('Continue'));
            expect(session.markItemDone).toHaveBeenCalledTimes(1);
        });

        it('opens a lesson completed just now for review and saves nothing more', async () => {
            const session = readyOn(mapping, { lesson: { side: 'white', pgn } });
            await studentTurn();
            finish();
            // The mark can still be saving.
            visitRead();
            expect(status()).toBe('review');
            expect(screen.getByTestId('study-lesson-completed')).toBeVisible();
            session.done.add(first.key);
            for (const text of ['Central space.', 'Now develop.', 'Well played.']) {
                fireEvent.click(button('Next Move'));
                expect(screen.getByText(text)).toBeVisible();
            }
            visitRead();
            expect(screen.getByText('Well played.')).toBeVisible();
            fireEvent.click(button('Next Move'));
            expect(screen.getByText('Last word.')).toBeVisible();
            expect(session.markItemDone).toHaveBeenCalledTimes(1);
        });

        it('keeps a replay of a saved completion and does not mark it again', () => {
            const session = readyOn(mapping, { lesson: { side: 'white', pgn }, isDone: true });
            expect(status()).toBe('review');
            fireEvent.click(button('Play again'));
            move('e2', 'e4');
            fireEvent.click(button('Continue'));
            visitRead();
            expect(status()).toBe('turn');
            expect(button('Next Move')).toBeDisabled();
            move('g1', 'f3');
            fireEvent.click(button('Continue'));
            expect(screen.getByText('Lesson complete')).toBeVisible();
            expect(session.markItemDone).not.toHaveBeenCalled();
        });

        const rows = () => screen.getAllByTestId('study-item');
        const visitSecondChapter = () => {
            fireEvent.click(rows()[1]);
            expect(status()).toBe('turn');
            expect(ground().pieces.has('e2')).toBe(true);
            fireEvent.click(rows()[0]);
        };
        const reload = (options: Parameters<typeof readyOn>[1] = {}) => {
            cleanup();
            return readyOn(mapping, { lesson: { side: 'white', pgn }, ...options });
        };

        it.each(['another chapter', 'a reload'])(
            'resumes the question, help, feedback and review after %s',
            async (how) => {
                const feedback = pgn.replace('} e5', '} (1. d4 {Try the other pawn.}) 1... e5');
                const lesson = { side: 'white' as const, pgn: feedback };
                const goAndReturn = () =>
                    how === 'a reload' ? void reload({ lesson }) : visitSecondChapter();
                readyOn(mapping, { lesson });
                await studentTurn();
                fireEvent.click(button('Show the move'));
                goAndReturn();
                expect(screen.getByTestId('study-lesson-solution')).toBeVisible();
                const arrow = { orig: 'e2', dest: 'e4', brush: 'green' };
                await waitFor(() => expect(ground().drawable.autoShapes).toEqual([arrow]));

                move('d2', 'd4');
                goAndReturn();
                expect(screen.getByText('Try the other pawn.')).toBeVisible();
                expect(ground().pieces.has('d4')).toBe(true);
                fireEvent.click(button('Try again'));
                expect(ground().pieces.has('d2')).toBe(true);
                expect(button('Hint')).toBeVisible();

                move('e2', 'e4');
                fireEvent.click(button('Continue'));
                goAndReturn();
                expect(status()).toBe('turn');
                expect(screen.getByText('Now develop.')).toBeVisible();
                expect(ground().pieces.has('e5')).toBe(true);

                fireEvent.click(button('Previous Move'));
                goAndReturn();
                expect(status()).toBe('review');
                expect(screen.getByText('Central space.')).toBeVisible();
                fireEvent.click(button('Back to lesson'));
                expect(screen.getByText('Now develop.')).toBeVisible();
            },
        );

        it('takes back a wrong move and plays a reply that were pending at a reload', async () => {
            const lesson = { side: 'white' as const, pgn: '1. e4 e5 2. Nf3 *' };
            readyOn(mapping, { lesson });
            await studentTurn();
            move('c2', 'c4');
            reload({ lesson });
            expect(status()).toBe('takingBack');
            await studentTurn();
            expect(ground().pieces.has('c2')).toBe(true);
            move('e2', 'e4');
            reload({ lesson });
            expect(status()).toBe('waiting');
            await studentTurn();
            expect(ground().pieces.has('e5')).toBe(true);
            // Both timeouts are now part of the saved attempt.
            reload({ lesson });
            expect(status()).toBe('turn');
            expect(ground().pieces.has('e5')).toBe(true);
        });

        it('keeps a finished lesson and a replay after a reload without marking it again', async () => {
            const session = readyOn(mapping, { lesson: { side: 'white', pgn } });
            await studentTurn();
            finish();
            expect(session.markItemDone).toHaveBeenCalledTimes(1);

            reload({ isDone: true });
            expect(status()).toBe('review');
            expect(screen.getByTestId('study-lesson-completed')).toBeVisible();
            fireEvent.click(button('Next Move'));
            reload({ isDone: true });
            expect(screen.getByText('Central space.')).toBeVisible();

            fireEvent.click(button('Play again'));
            move('e2', 'e4');
            const reloaded = reload({ isDone: true });
            expect(status()).toBe('waiting');
            fireEvent.click(button('Continue'));
            move('g1', 'f3');
            fireEvent.click(button('Continue'));
            expect(screen.getByText('Lesson complete')).toBeVisible();
            expect(reloaded.markItemDone).not.toHaveBeenCalled();
        });

        it('starts over for another member, cohort, preview or version of the chapter', async () => {
            onTestFinished(() => {
                mocks.user.username = 'student';
            });
            readyOn(mapping, { lesson: { side: 'white', pgn } });
            await studentTurn();
            const expectFreshStart = () => {
                expect(status()).toBe('turn');
                expect(ground().pieces.has('e2')).toBe(true);
            };
            move('e2', 'e4');
            reload();
            expect(status()).toBe('waiting');

            mocks.user.username = 'other';
            reload();
            expectFreshStart();
            mocks.user.username = 'student';
            const preview = new URLSearchParams({ preview: PREVIEW_RETURN, view: 'read' });
            for (const params of [new URLSearchParams({ cohort: '1000-1100' }), preview]) {
                mocks.searchParams = params;
                reload();
                expectFreshStart();
            }
            mocks.searchParams = new URLSearchParams();
            reload();
            expect(status()).toBe('waiting');
            reload({ lesson: { side: 'white', pgn: pgn.replace('Central', 'More') } });
            expectFreshStart();
        });
    });

    it('does not mistake a reviewed rook move for a promotion', () => {
        // The pawn stands on the rook's square at the end of the game.
        const pgn = '[SetUp "1"]\n[FEN "8/R6k/P7/8/8/8/8/7K w - - 0 1"]\n\n1. Ra8 Kg7 2. a7 Kh7 *';
        readyOn(mapping, { lesson: { side: 'white', pgn }, isDone: true });
        expect(screen.getByTestId('study-lesson-completed')).toBeVisible();
        move('a7', 'a8');
        expect(screen.queryByTestId('promotion-dialog')).toBeNull();
        expect(screen.getByText('1. Ra8')).toBeVisible();
    });

    it('prompts on an unannotated turn and replies without waiting for Continue', async () => {
        readyOn(mapping, {
            lesson: { side: 'white', pgn: '1. e4 e5 {Black answers.} 2. Nf3 *' },
        });
        expect(await screen.findByText('What would you play here?')).toBeVisible();
        move('e2', 'e4');
        expectNoText('What would you play here?');
        expectNoButton('Continue');
        expect(spaceDown().defaultPrevented).toBe(false);
        expect(ground().pieces.has('e5')).toBe(false);
        expect(await screen.findByText('Black answers.')).toBeVisible();
        expect(ground().pieces.has('e5')).toBe(true);
        expect(ground().movable.color).toBe('white');
        move('g1', 'f3');
        expect(screen.getByText('Lesson complete')).toBeVisible();
    });

    it('lets the student mark a chapter without moves as done', async () => {
        const session = readyOn(mapping, {
            lesson: { side: 'white', pgn: '[Event "Intro"]\n\n{Welcome} *' },
        });
        expect(await screen.findByRole('button', { name: 'Next chapter' })).toBeVisible();
        expect(screen.getByText('Welcome')).toBeVisible();
        expectNoText('Lesson complete');
        expectNoButton('Play again');
        expect(session.markItemDone).not.toHaveBeenCalled();
        expect(screen.getByTestId('study-mark-done')).toBeEnabled();
    });

    it('continues once per Space press without scrolling or revealing the next move', async () => {
        readyOn(mapping, {
            lesson: {
                side: 'white',
                pgn: '1. e4 {Central space.} e5 {Now develop.} 2. Nf3 {[%dojoHint Knight]} *',
            },
        });
        expect(await studentTurn()).not.toHaveAttribute('aria-keyshortcuts');
        expectNoText('Space');
        move('e2', 'e4');
        // Keep Space out of the button name. aria-keyshortcuts exposes it separately.
        const continueButton = button('Continue');
        expect(continueButton).toBeEnabled();
        expect(continueButton).toHaveAttribute('aria-keyshortcuts', 'Space');
        const keycap = within(continueButton).getByText('Space');
        expect(keycap.tagName).toBe('KBD');
        expect(keycap).toHaveAttribute('aria-hidden', 'true');
        expect(spaceDown().defaultPrevented).toBe(true);
        expect(ground().pieces.has('e5')).toBe(true);
        expect(screen.getByText('Now develop.')).toBeVisible();
        expectNoButton('Continue');
        expectNoText('Space');
        expect(button('Show the move')).toBeVisible();
        expect(button('Show the move')).not.toHaveAttribute('aria-keyshortcuts');
        expect(screen.queryByTestId('study-lesson-solution')).toBeNull();
        expect(spaceDown(document.body, { repeat: true }).defaultPrevented).toBe(true);
        const input = render(<input />).getByRole('textbox');
        expect(spaceDown(input, { repeat: true }).defaultPrevented).toBe(false);
        fireEvent.keyUp(document.body, space);

        expect(spaceDown().defaultPrevented).toBe(false);
        expect(ground().movable.color).toBe('white');
        expect(ground().drawable.autoShapes).toEqual([]);
        // The next turn shows its hint, but Space must not reveal the move.
        expect(screen.getByText('Knight')).toBeVisible();
        expect(button('Show the move')).toHaveAttribute('aria-expanded', 'false');
    });

    describe('with a hint on both turns', () => {
        const pgn =
            '1. e4 {[%dojoHint Advance] Central space.} (1. d4 {Try the other pawn.}) e5 {Now develop.} 2. Nf3 {[%dojoHint Knight] Well played.} *';
        const setting = 'study.alwaysShowHints:student';
        const start = async () => {
            readyOn(mapping, { lesson: { side: 'white', pgn } });
            await studentTurn();
        };
        const continueToSecondTurn = () => {
            move('e2', 'e4');
            fireEvent.click(button('Continue'));
        };
        const retryWrongMove = () => {
            move('d2', 'd4');
            fireEvent.click(button('Try again'));
        };
        const expectHint = (text: string) => expect(screen.getByText(text)).toBeVisible();

        it('keeps the hint choice on retries and resets it on the next turn', async () => {
            await start();
            fireEvent.click(button('Hide hint'));
            retryWrongMove();
            expectNoText('Advance');
            fireEvent.click(button('Hint'));
            retryWrongMove();
            expectHint('Advance');
            fireEvent.click(button('Hide hint'));

            continueToSecondTurn();
            expectHint('Knight');
            expect(ground().drawable.autoShapes).toEqual([]);
        });

        it('applies hint settings and Reset without restarting the lesson', async () => {
            await start();
            continueToSecondTurn();
            const boards = vi.mocked(Chessground).mock.calls.length;
            fireEvent.click(button('Hide hint'));

            fireEvent.click(screen.getByTestId('study-text-settings'));
            const toggle = screen.getByRole('switch', { name: 'Always show hints' });
            expect(toggle).toBeChecked();
            expectNoText('Knight');
            fireEvent.click(toggle);
            expect(toggle).not.toBeChecked();
            expect(localStorage.getItem(setting)).toBe('false');
            expectNoText('Knight');
            fireEvent.click(toggle);
            expectHint('Knight');
            fireEvent.click(toggle);
            expectNoText('Knight');

            const slider = screen.getByRole<HTMLInputElement>('slider', { name: 'Text size' });
            const automatic = slider.value;
            fireEvent.change(slider, { target: { value: '30' } });
            fireEvent.click(button('Reset'));
            expect(toggle).toBeChecked();
            expect(slider).toHaveValue(automatic);
            expectHint('Knight');

            expect(screen.getByText('Now develop.')).toBeVisible();
            expect(ground().pieces.has('e4')).toBe(true);
            expect(ground().movable.color).toBe('white');
            expect(vi.mocked(Chessground).mock.calls).toHaveLength(boards);
        });

        it('remembers hint settings per account and lets the student request a hint', async () => {
            onTestFinished(() => {
                mocks.user.username = 'student';
            });
            localStorage.setItem(setting, 'false');
            await start();
            expectNoText('Advance');
            fireEvent.click(button('Hint'));
            expectHint('Advance');
            continueToSecondTurn();
            expectNoText('Knight');
            expect(button('Hint')).toBeVisible();
            cleanup();

            mocks.user.username = 'other';
            await start();
            expectHint('Advance');
            expect(localStorage.getItem(setting)).toBe('false');
        });
    });

    it('continues with Space after a move played while a catalog row had focus', async () => {
        readyOn(mapping, {
            lesson: { side: 'white', pgn: '1. e4 {Central space.} e5 {Now develop.} 2. Nf3 *' },
        });
        await studentTurn();
        const row = screen.getAllByTestId('study-item')[0];
        act(() => row.focus());
        expect(row).toHaveFocus();

        move('e2', 'e4');
        const board = screen.getByTestId('lesson-board');
        expect(board).toHaveFocus();
        // Controls inside the board, such as promotion choices, handle their own Space presses.
        expect(spaceDown(screen.getByTestId('chessground-board')).defaultPrevented).toBe(false);
        expect(spaceDown(board, { ctrlKey: true }).defaultPrevented).toBe(false);
        const dialog = render(<dialog open />);
        expect(spaceDown(board).defaultPrevented).toBe(false);
        dialog.unmount();
        expect(ground().pieces.has('e5')).toBe(false);

        expect(spaceDown(board).defaultPrevented).toBe(true);
        expect(ground().pieces.has('e5')).toBe(true);
        expect(screen.getByText('Now develop.')).toBeVisible();
        expect(spaceDown(board, { repeat: true }).defaultPrevented).toBe(true);
    });

    it('leaves focus on a control chosen before the automatic reply', async () => {
        readyOn(mapping, {
            lesson: { side: 'white', pgn: '1. e4 e5 {Black answers.} 2. Nf3 *' },
        });
        await studentTurn();
        expect(screen.getByTestId('lesson-board')).not.toHaveFocus();
        move('e2', 'e4');
        const read = screen.getByTestId('study-mode-read');
        act(() => read.focus());
        expect(await screen.findByText('Black answers.')).toBeVisible();
        expect(read).toHaveFocus();
    });

    it('leaves Space to controls, dialogs, shortcuts and other reader modes', async () => {
        readyOn(mapping, { lesson: { side: 'white', pgn: '1. e4 {Central space.} e5 *' } });
        await studentTurn();
        move('e2', 'e4');
        const read = screen.getByTestId('study-mode-read');
        const input = render(<input />).getByRole('textbox');
        expect(spaceDown(input).defaultPrevented).toBe(false);
        expect(spaceDown(read).defaultPrevented).toBe(false);
        expect(spaceDown(button('Continue')).defaultPrevented).toBe(false);
        expect(spaceDown(document.body, { shiftKey: true }).defaultPrevented).toBe(false);
        const handled = new KeyboardEvent('keydown', { ...space, bubbles: true, cancelable: true });
        handled.preventDefault();
        fireEvent(document.body, handled);
        const dialog = render(<dialog open />);
        expect(spaceDown().defaultPrevented).toBe(false);
        dialog.unmount();
        expect(button('Continue')).toBeEnabled();
        expect(ground().pieces.has('e5')).toBe(false);

        fireEvent.click(read);
        expect(screen.getByTestId('pgn-text')).toBeVisible();
        expect(spaceDown().defaultPrevented).toBe(false);
    });

    it('plays White automatically and takes back an incorrect reply by Black', async () => {
        readyOn(mapping, { lesson: { side: 'black', pgn: '1. e4 e5 *' } });
        expect(spaceDown().defaultPrevented).toBe(false);
        expect(ground().pieces.has('e4')).toBe(false);
        expect(await studentTurn()).toBeVisible();
        expectNoText('Black to move');
        expect(ground().orientation).toBe('black');
        expect(ground().pieces.has('e4')).toBe(true);
        expect(screen.getByText('What would you play here?')).toBeVisible();
        move('d7', 'd5');
        expect(screen.getByText('Not that one. Try again.')).toBeVisible();
        expectNoText('What would you play here?');
        await waitFor(() => expect(ground().pieces.has('d7')).toBe(true));
        expect(ground().movable.color).toBe('black');
        move('e7', 'e5');
        expect(screen.getByText('Lesson complete')).toBeVisible();
    });
});
