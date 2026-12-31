'use client';

import { RequestSnackbar, useRequest } from '@/api/Request';
import PurchaseCoursePage from '@/app/[locale]/(scoreboard)/courses/[type]/[id]/[chapter]/[module]/PurchaseCoursePage';
import { useAuth, useFreeTier } from '@/auth/Auth';
import { toColor } from '@/board/Board';
import PgnBoard, { PgnBoardSlots } from '@/board/pgn/PgnBoard';
import { CustomUnderboardTab } from '@/board/pgn/boardTools/underboard/underboardTabs';
import { ManualSizesProvider } from '@/board/pgn/manualSizes';
import { EngineControlContext } from '@/board/pgn/pgnText/engine/EngineControl';
import { isStaticVideoPage } from '@/coep/staticVideoPages';
import { Link } from '@/components/navigation/Link';
import { CourseAbout } from '@/components/profile/trainingPlan/study/CourseAbout';
import { CourseCover } from '@/components/profile/trainingPlan/study/CourseCover';
import { CourseOverview } from '@/components/profile/trainingPlan/study/CourseOverview';
import { LessonBoard } from '@/components/profile/trainingPlan/study/LessonBoard';
import { PracticeLayout } from '@/components/profile/trainingPlan/study/PracticeLayout';
import { useReaderTextSize } from '@/components/profile/trainingPlan/study/ReaderTextSettings';
import { ReaderFonts } from '@/components/profile/trainingPlan/study/ReaderTypography';
import { SolveBoard, SolveStatus } from '@/components/profile/trainingPlan/study/SolveBoard';
import type { SolveReview } from '@/components/profile/trainingPlan/study/SolveCard';
import { StudyBoardActions } from '@/components/profile/trainingPlan/study/StudyBoardActions';
import { StudyCatalog } from '@/components/profile/trainingPlan/study/StudyCatalog';
import { StudyLayout } from '@/components/profile/trainingPlan/study/StudyLayout';
import {
    PracticeStatus,
    StudyPanel,
    StudyPanelProps,
} from '@/components/profile/trainingPlan/study/StudyPanel';
import {
    availableStudyModes,
    chapterOf,
    StudyChapter,
    StudyItem,
} from '@/components/profile/trainingPlan/study/book';
import { BookPane } from '@/components/profile/trainingPlan/study/bookview/BookPane';
import { canEditCourse, ItemView } from '@/components/profile/trainingPlan/study/courseEditor';
import {
    courseManageHref,
    courseOverviewPart,
} from '@/components/profile/trainingPlan/study/courseParts';
import {
    ChapterEditorHandle,
    ChapterEditorPane,
} from '@/components/profile/trainingPlan/study/edit/ChapterEditorPane';
import type { SectionTarget } from '@/components/profile/trainingPlan/study/edit/SectionSettingsPane';
import { findDraft } from '@/components/profile/trainingPlan/study/edit/draftStorage';
import { lessonStatsSource } from '@/components/profile/trainingPlan/study/lessonStats';
import { PreviewBar } from '@/components/profile/trainingPlan/study/manage/PreviewBar';
import { previewReturnPath } from '@/components/profile/trainingPlan/study/manage/previewRoute';
import { taskTitle } from '@/components/profile/trainingPlan/study/selectors';
import {
    StudyBoard,
    StudyMode,
    StudyReady,
    StudySource,
    useStudy,
} from '@/components/profile/trainingPlan/study/useStudy';
import { GameContext } from '@/context/useGame';
import { isCourseAuthorOrAdmin } from '@/database/course';
import PgnErrorBoundary from '@/games/view/PgnErrorBoundary';
import { useNextSearchParams } from '@/hooks/useNextSearchParams';
import { useRouter as useLocaleRouter } from '@/i18n/navigation';
import LoadingPage from '@/loading/LoadingPage';
import { Chess } from '@jackstenglein/chess';
import { MenuBook } from '@mui/icons-material';
import {
    Box,
    Button,
    Container,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Stack,
    Typography,
    useScrollTrigger,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useNavigationGuard } from 'next-navigation-guard';
import { useRouter } from 'next/navigation';
import { ReactNode, Ref, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocalStorage } from 'usehooks-ts';

const READER_TAB = 'reader';

const NO_DONE_MARKS = new Set<string>();

interface CoursePreview {
    returnPath: string;
    fullscreenHeader: Ref<HTMLDivElement>;
}

function PreviewHeader({
    returnPath,
    fullscreen,
}: {
    returnPath: string;
    fullscreen: HTMLDivElement | null;
}) {
    const router = useLocaleRouter();
    // The mobile navbar slides out while scrolling down.
    const hideNavbar = useScrollTrigger({ threshold: 20 });
    const bar = <PreviewBar onExit={() => router.replace(returnPath)} />;
    if (fullscreen) return createPortal(bar, fullscreen);
    return (
        <Box
            sx={{
                position: 'sticky',
                top: {
                    xs: hideNavbar ? 0 : 'var(--navbar-height, 60px)',
                    md: 'var(--navbar-height, 75px)',
                },
                zIndex: (theme) => theme.zIndex.appBar,
            }}
        >
            {bar}
        </Box>
    );
}

export function StudyPage({ source: routeSource }: { source: StudySource }) {
    const { user } = useAuth();
    const { searchParams } = useNextSearchParams();
    const [fullscreen, setFullscreen] = useState<HTMLDivElement | null>(null);
    const returnPath = previewReturnPath(searchParams.get('preview'));
    const header = returnPath && <PreviewHeader returnPath={returnPath} fullscreen={fullscreen} />;
    if (!user) {
        return (
            <>
                {header}
                <LoadingPage />
            </>
        );
    }
    // Only the member's own cohort records progress. Other cohorts open in browse mode.
    const cohort = searchParams.get('cohort');
    const source: StudySource =
        routeSource.kind === 'task' && cohort && cohort !== user.dojoCohort
            ? { ...routeSource, cohort }
            : routeSource;
    const visitKey =
        source.kind === 'course'
            ? `course:${source.courseType}/${source.courseId}`
            : `task:${source.taskId}/${source.cohort ?? ''}`;
    const view = searchParams.get('view');
    const contents =
        view === 'manage' ||
        view === 'contents' ||
        (source.kind === 'course' &&
            view !== 'read' &&
            !searchParams.has('item') &&
            !searchParams.has('edit'));
    return (
        <>
            {header}
            <StudyContent
                key={`${visitKey}/${contents ? 'contents' : 'reader'}/${returnPath ?? ''}`}
                lessonScope={`${user.username} ${returnPath ? 'preview ' : ''}${visitKey}`}
                source={source}
                contents={contents}
                preview={returnPath ? { returnPath, fullscreenHeader: setFullscreen } : undefined}
            />
        </>
    );
}

function OpenManager({ href }: { href: string }) {
    const router = useLocaleRouter();
    useEffect(() => {
        router.replace(href);
    }, [href, router]);
    return <LoadingPage />;
}

function StudyContent({
    source,
    lessonScope,
    contents,
    preview,
}: {
    source: StudySource;
    /** Identifies the member and the course or task for saved lesson attempts. */
    lessonScope: string;
    contents: boolean;
    preview?: CoursePreview;
}) {
    const t = useTranslations('study');
    const { searchParams } = useNextSearchParams();
    const { user } = useAuth();
    const [editorDirty, setEditorDirty] = useState(false);
    const study = useStudy(
        preview ? { ...source, preview: true } : source,
        searchParams.get(contents ? 'resume' : 'item'),
        editorDirty,
        contents ? 'contents' : 'reader',
    );
    const basePath =
        source.kind === 'course'
            ? `/study/course/${encodeURIComponent(source.courseType)}/${encodeURIComponent(source.courseId)}`
            : `/study/${encodeURIComponent(source.taskId)}`;
    const hrefFor = (target: 'reader' | 'contents', key: string) => {
        const params = new URLSearchParams();
        const cohort = searchParams.get('cohort');
        if (cohort) params.set('cohort', cohort);
        if (preview) {
            params.set('preview', preview.returnPath);
            if (target === 'reader') params.set('view', 'read');
        }
        if (target === 'contents') {
            params.set('view', 'contents');
            params.set('resume', key);
        } else {
            params.set('item', key);
        }
        return `${basePath}?${params}`;
    };
    const isFreeTier = useFreeTier();

    if (study.status === 'loading') {
        return <LoadingPage />;
    }
    if (study.status === 'error') {
        return (
            <Container sx={{ py: 5 }}>
                <Typography color='error'>{String(study.error)}</Typography>
            </Container>
        );
    }
    if (study.status === 'blocked') {
        return <PurchaseCoursePage course={study.course} isFreeTier={isFreeTier} />;
    }
    if (study.status === 'no-material' || study.status === 'empty') {
        const part = study.status === 'empty' ? courseOverviewPart(study.courses) : undefined;
        const manage =
            !preview && contents && part && canEditCourse(user, part)
                ? courseManageHref(part, source.kind === 'task' ? source.taskId : undefined)
                : undefined;
        if (manage && searchParams.get('view') === 'manage') return <OpenManager href={manage} />;
        let emptyMessage = t('noMaterial');
        if (study.status === 'empty' && !study.book.chapters.length) {
            emptyMessage =
                study.courses.length && study.book.skipped === 0
                    ? t('coursePage.empty')
                    : t('catalog.empty', { count: study.book.skipped });
        }
        return (
            <Container sx={{ py: 5 }}>
                <Stack spacing={2}>
                    <Stack direction='row' spacing={2} sx={{ alignItems: 'center' }}>
                        {contents && part && (
                            <CourseCover
                                src={part.coverUrl}
                                kind={part.kind}
                                size={{ xs: 56, md: 84 }}
                            />
                        )}
                        <Typography variant='h5' component='h1'>
                            {study.status === 'no-material'
                                ? taskTitle(study.task, user?.dojoCohort ?? '')
                                : study.book.title}
                        </Typography>
                    </Stack>
                    {contents && <CourseAbout about={part?.about} />}
                    <Typography>{emptyMessage}</Typography>
                    {manage && (
                        <Button component={Link} href={manage} sx={{ alignSelf: 'flex-start' }}>
                            {t('overview.manage')}
                        </Button>
                    )}
                    {!preview && (
                        <Button
                            component={Link}
                            href='/profile?view=progress'
                            sx={{ alignSelf: 'flex-start' }}
                        >
                            {t('backToPlan')}
                        </Button>
                    )}
                </Stack>
            </Container>
        );
    }
    if (contents) {
        if (!preview && searchParams.get('view') === 'manage') {
            const part = courseOverviewPart(study.courses);
            if (part && canEditCourse(user, part)) {
                return (
                    <OpenManager
                        href={courseManageHref(
                            part,
                            source.kind === 'task' ? source.taskId : undefined,
                        )}
                    />
                );
            }
        }
        return (
            <CourseOverview
                study={study}
                source={source}
                preview={!!preview}
                readerHref={(key) => hrefFor('reader', key)}
            />
        );
    }
    return (
        <StudyReadyView
            study={study}
            lessonScope={lessonScope}
            coursePreview={preview}
            contentsHref={hrefFor('contents', study.current.key)}
            editorDirty={editorDirty}
            onDirtyChange={setEditorDirty}
            startEditing={
                searchParams.get('edit') === '1' && searchParams.get('item') === study.current.key
            }
        />
    );
}

function StudyReadyView({
    study,
    lessonScope,
    coursePreview,
    contentsHref,
    startEditing,
    editorDirty,
    onDirtyChange,
}: {
    study: StudyReady;
    lessonScope: string;
    coursePreview?: CoursePreview;
    contentsHref: string;
    startEditing: boolean;
    editorDirty: boolean;
    onDirtyChange: (dirty: boolean) => void;
}) {
    const { user } = useAuth();
    const course = chapterOf(study.book, study.current)?.course;
    const editable = !coursePreview && course && canEditCourse(user, course);
    // Reopen the editor after a reload if this tab has an unsaved draft.
    const [editing, setEditing] = useState(
        () => !!editable && (startEditing || !!findDraft(user?.username, course)),
    );
    const [savedPreview, setSavedPreview] = useState<ItemView>();
    const [sectionTarget, setSectionTarget] = useState<SectionTarget>();
    const sectionOpener = useRef<Element | null>(null);
    // A combined book can include chapters from other courses.
    const openSection =
        sectionTarget?.course.type === course?.type && sectionTarget?.course.id === course?.id
            ? sectionTarget
            : undefined;
    const editorPane = useRef<ChapterEditorHandle>(null);
    const t = useTranslations('study');
    const tGuard = useTranslations('games.unsavedNavigationGuard');
    const tNav = useTranslations('navbar');
    const [blockedSelect, setBlockedSelect] = useState(false);
    const [catalogOpen, setCatalogOpen] = useLocalStorage('study.catalogOpen', true);
    const markRequest = useRequest();

    // The page guards edits until the first save creates a copy. The board guards the copy.
    // The chapter editor handles its own save or discard prompt.
    const confirmEditorExit = useCallback(
        async () => (await editorPane.current?.flush()) ?? true,
        [],
    );
    const guard = useNavigationGuard({
        enabled: study.pendingEdits || editorDirty,
        confirm: editorDirty ? confirmEditorExit : undefined,
    });
    const router = useRouter();
    useEffect(() => {
        if (!editorDirty && !study.pendingEdits) return;
        // Next's Link bypasses the guarded router's push method.
        const guardLink = (event: MouseEvent) => {
            if (
                event.defaultPrevented ||
                event.button !== 0 ||
                event.ctrlKey ||
                event.metaKey ||
                event.altKey ||
                event.shiftKey ||
                !(event.target instanceof Element)
            )
                return;
            const link = event.target.closest<HTMLAnchorElement>('a[href]');
            if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download'))
                return;
            const url = new URL(link.href);
            if (
                url.origin !== window.location.origin ||
                (url.pathname === window.location.pathname &&
                    url.search === window.location.search) ||
                isStaticVideoPage(url.pathname) !== isStaticVideoPage(window.location.pathname)
            )
                return;
            event.preventDefault();
            event.stopImmediatePropagation();
            router.push(url.pathname + url.search + url.hash);
        };
        document.addEventListener('click', guardLink, true);
        return () => document.removeEventListener('click', guardLink, true);
    }, [editorDirty, study.pendingEdits, router]);
    useEffect(() => {
        if (!study.pendingEdits) return;
        const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [study.pendingEdits]);

    const { session, book, current, board, select } = study;
    const task = session?.task;
    const mapping = session?.mapping;
    const currentCount = session?.currentCount;
    const milestoneProgress = useMemo(
        () =>
            task && mapping && currentCount !== undefined
                ? { task, mapping, currentCount }
                : undefined,
        [task, mapping, currentCount],
    );
    const isDone = session?.done.has(current.key) ?? false;
    const hasCopy = Boolean(board?.context.game) && current.kind === 'canonical';
    const preview = savedPreview?.key === current.key && hasCopy ? savedPreview : undefined;
    // The author sees the saved chapter instead of a personal copy until they open the copy.
    const shownBoard =
        preview && board
            ? {
                  ...board,
                  key: `${board.key}:course-preview`,
                  pgn: preview.pgn,
                  latestPgn: () => preview.pgn,
                  orientation: board.mode.kind === 'solve' ? board.orientation : preview.plan.side,
              }
            : board;
    const targetReached =
        session?.mapping.unit && session.currentCount >= session.totalCount
            ? session.totalCount - (session.task.startCount ?? 0)
            : undefined;

    const onSelect = async (item: StudyItem) => {
        if (item.key === current.key) {
            setSectionTarget(undefined);
            return;
        }
        if (editorPane.current && !(await editorPane.current.flush())) return;
        if (!select(item)) {
            setBlockedSelect(true);
        } else {
            setSavedPreview(undefined);
            setSectionTarget(undefined);
            if (editing) {
                const target = chapterOf(book, item)?.course;
                if (!target || !canEditCourse(user, target)) setEditing(false);
            }
        }
    };
    const startEdit = () => {
        if (study.canLeaveBoard()) setEditing(true);
        else setBlockedSelect(true);
    };
    const toggleSection = (chapter: StudyChapter) => {
        if (!chapter.course || !chapter.section) return;
        sectionOpener.current = document.activeElement;
        const { id } = chapter.section;
        setSectionTarget(
            openSection?.id === id
                ? undefined
                : { course: chapter.course, id, itemKey: chapter.items[0].key },
        );
    };
    const closeSection = () => {
        setSectionTarget(undefined);
        if (sectionOpener.current instanceof HTMLElement)
            sectionOpener.current.focus({ preventScroll: true });
    };
    const finishEdit = (item?: ItemView) => {
        if (item) {
            study.showSavedChapter(item);
            setSavedPreview(hasCopy ? item : undefined);
        }
        setSectionTarget(undefined);
        setEditing(false);
        onDirtyChange(false);
        const url = new URL(window.location.href);
        if (url.searchParams.has('edit')) {
            url.searchParams.delete('edit');
            window.history.replaceState(window.history.state, '', url);
        }
    };
    const onSetMode = (kind: StudyMode['kind']) => {
        if (study.setMode(current, kind)) setSavedPreview(undefined);
        else setBlockedSelect(true);
    };
    // The member can switch items before the mark or count refresh finishes.
    const mark = (opts?: { stop: boolean }) => {
        if (!session) return;
        markRequest.onStart();
        session
            .markItemDone(current, opts)
            .then(() => markRequest.onSuccess(), markRequest.onFailure);
    };
    const onMarkDone = () => {
        if (!markRequest.isLoading()) mark({ stop: true });
    };
    // Keep the clock running between puzzles. Done stops it.
    const onSolveComplete = () => {
        if (!isDone) mark();
    };
    const onUndo = () => {
        if (!session || markRequest.isLoading()) return;
        markRequest.onStart();
        session.undoMark(current.key).then(() => markRequest.onSuccess(), markRequest.onFailure);
    };

    const panelProps: StudyPanelProps = {
        book,
        preview: !!coursePreview,
        current,
        session,
        hasCopy: hasCopy && !preview,
        onOpenCopy: preview ? () => setSavedPreview(undefined) : undefined,
        isDone,
        chapterMode: board?.chapterMode,
        mode: study.bookMode ? 'book' : board?.mode.kind,
        mark: session && { canUndo: session.canUndo, saving: markRequest.isLoading(), onUndo },
        onMarkDone,
        onSelect: (item) => void onSelect(item),
        onSetMode,
        onEditChapter: editable ? startEdit : undefined,
    };
    const renderPracticePanel = (status: PracticeStatus, solveReview?: SolveReview) => (
        <StudyPanel
            {...panelProps}
            status={status}
            solveReview={solveReview}
            practiceExport={
                shownBoard && !shownBoard.disableExport && course
                    ? {
                          getPgn: shownBoard.latestPgn,
                          beforeFinish: isCourseAuthorOrAdmin(user, course),
                      }
                    : undefined
            }
        />
    );

    // With only one panel, the board hides the tab strip.
    const rightTabs: CustomUnderboardTab[] = [
        {
            name: READER_TAB,
            tooltip: tNav('reader'),
            icon: <MenuBook />,
            element: <StudyPanel {...panelProps} />,
        },
    ];

    return (
        <>
            <ReaderFonts />
            <StudyLayout
                catalog={(onCollapse, onNavigate) => (
                    <StudyCatalog
                        book={book}
                        contentsHref={contentsHref}
                        current={current}
                        done={session?.done ?? NO_DONE_MARKS}
                        workedOn={study.workedOn}
                        historyStatus={session?.historyStatus ?? 'complete'}
                        browsing={!session}
                        taskProgress={milestoneProgress}
                        unit={session?.mapping.mapped ? session.mapping.unit : undefined}
                        targetReached={targetReached}
                        sectionSettings={
                            editing && editable
                                ? {
                                      course,
                                      open: openSection?.id,
                                      onOpen: (chapter) => {
                                          onNavigate?.();
                                          toggleSection(chapter);
                                      },
                                  }
                                : undefined
                        }
                        onSelect={(item) => {
                            onNavigate?.();
                            void onSelect(item);
                        }}
                        onCollapse={onCollapse}
                    />
                )}
                catalogOpen={catalogOpen}
                onToggleCatalog={() => setCatalogOpen(!catalogOpen)}
            >
                {editing && editable ? (
                    <ChapterEditorPane
                        key={`${course.type}/${course.id}`}
                        ref={editorPane}
                        courseRef={course}
                        itemKey={current.key}
                        sectionTarget={openSection}
                        onCloseSection={closeSection}
                        onClose={finishEdit}
                        onDirtyChange={onDirtyChange}
                    />
                ) : study.bookMode ? (
                    <BookPane
                        board={shownBoard}
                        panel={panelProps}
                        fullscreenHeader={coursePreview?.fullscreenHeader}
                    >
                        <StudyBoardVisit onChange={study.setStudyBoardMounted} />
                    </BookPane>
                ) : !board || !shownBoard ? (
                    <LoadingPage />
                ) : (
                    // Switching modes remounts the board. Remember the size for this item.
                    <ManualSizesProvider key={current.key}>
                        <PgnErrorBoundary
                            key={shownBoard.key}
                            pgn={shownBoard.pgn}
                            disableExport={board.disableExport}
                            // The error replaces the panel and the edit button in its footer.
                            fallbackActions={
                                editable && (
                                    <Button onClick={startEdit} sx={{ alignSelf: 'flex-start' }}>
                                        {t('edit.start')}
                                    </Button>
                                )
                            }
                        >
                            <StudyBoardVisit onChange={study.setStudyBoardMounted} />
                            {board.mode.kind === 'lesson' ? (
                                <LessonBoard
                                    board={shownBoard}
                                    panel={renderPracticePanel}
                                    onComplete={onSolveComplete}
                                    isDone={isDone}
                                    progressKey={`${lessonScope} ${shownBoard.key}`}
                                    statsSource={
                                        coursePreview
                                            ? undefined
                                            : lessonStatsSource(course, current, hasCopy)
                                    }
                                />
                            ) : board.mode.kind === 'solve' || board.mode.kind === 'memorize' ? (
                                <SolvePane
                                    board={shownBoard}
                                    playBothSides={board.mode.playBothSides}
                                    inlineSolution={
                                        !availableStudyModes(current, board.chapterMode).includes(
                                            'read',
                                        )
                                    }
                                    panel={renderPracticePanel}
                                    onComplete={onSolveComplete}
                                />
                            ) : (
                                <ReadPane
                                    board={shownBoard}
                                    preview={!!coursePreview || !!preview}
                                    rightTabs={rightTabs}
                                    onInitialize={study.onBoardInitialize}
                                />
                            )}
                        </PgnErrorBoundary>
                    </ManualSizesProvider>
                )}
            </StudyLayout>

            <RequestSnackbar request={study.copyRequest} />
            <RequestSnackbar request={markRequest} />

            <Dialog open={blockedSelect} onClose={() => setBlockedSelect(false)}>
                <DialogTitle>{t('session.savingTitle')}</DialogTitle>
                <DialogContent>
                    {study.copyRequest.isFailure()
                        ? t('session.unsavedBody')
                        : t('session.savingBody')}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setBlockedSelect(false)}>{tGuard('cancel')}</Button>
                </DialogActions>
            </Dialog>

            <Dialog open={guard.active} onClose={guard.reject}>
                <DialogTitle>{tGuard('title')}</DialogTitle>
                <DialogContent>{tGuard('gameWarning')}</DialogContent>
                <DialogActions>
                    <Button onClick={guard.reject}>{tGuard('cancel')}</Button>
                    <Button color='error' onClick={guard.accept}>
                        {tGuard('leave')}
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
}

// Opening the editor unmounts this component so editing time does not count toward study.
function StudyBoardVisit({ onChange }: { onChange: (mounted: boolean) => void }) {
    useEffect(() => {
        onChange(true);
        return () => onChange(false);
    }, [onChange]);
    return null;
}

// Keep the board context stable so toggling the engine preserves the move list's scroll position.
const READ_SLOTS: PgnBoardSlots = { boardButtons: <StudyBoardActions /> };

function ReadPane({
    board,
    preview,
    rightTabs,
    onInitialize,
}: {
    board: StudyBoard;
    preview: boolean;
    rightTabs: CustomUnderboardTab[];
    onInitialize: StudyReady['onBoardInitialize'];
}) {
    const [pgn] = useState(board.latestPgn);
    const [engineOn, setEngineOn] = useState(false);
    const { size } = useReaderTextSize();
    const engineControl = useMemo(
        () => ({ enabled: engineOn, setEnabled: setEngineOn }),
        [engineOn],
    );

    return (
        <GameContext.Provider value={preview ? {} : board.context}>
            <EngineControlContext.Provider value={engineControl}>
                <PgnBoard
                    pgn={pgn}
                    startOrientation={board.orientation}
                    onInitialize={preview ? undefined : onInitialize}
                    disableExport={board.disableExport}
                    showPlayerHeaders={false}
                    underboardTabs={[]}
                    rightTabs={rightTabs}
                    initialRightTab={READER_TAB}
                    commentaryTextSize={size}
                    allowMoveDeletion={!preview}
                    allowDeleteBefore={!preview}
                    slots={READ_SLOTS}
                />
            </EngineControlContext.Provider>
        </GameContext.Provider>
    );
}

/**
 * Use the same board size as Read to keep the catalog aligned. Each new board resets the
 * puzzle to the prompt.
 */
function SolvePane({
    board,
    playBothSides,
    inlineSolution,
    panel,
    onComplete,
}: {
    board: StudyBoard;
    playBothSides: boolean;
    inlineSolution: boolean;
    panel: (status: SolveStatus, review?: SolveReview) => ReactNode;
    onComplete: () => void;
}) {
    const [pgn] = useState(board.latestPgn);
    const [status, setStatus] = useState<SolveStatus>(() => {
        if (!playBothSides) return { kind: 'prompt', toMove: board.orientation };
        const start = new Chess({ pgn });
        start.seek(null);
        return { kind: 'prompt', toMove: toColor(start) };
    });
    const completed = useRef(false);
    const onSolved = () => {
        if (completed.current) return;
        completed.current = true;
        onComplete();
    };
    return (
        <PracticeLayout
            mode='solve'
            boardKey={board.key}
            board={
                <SolveBoard
                    pgn={pgn}
                    side={playBothSides ? 'both' : board.orientation}
                    givenUp={status.kind === 'givenUp'}
                    onStatus={setStatus}
                    onComplete={onSolved}
                />
            }
            panel={panel(
                status,
                inlineSolution
                    ? { kind: 'inline', pgn, giveUp: () => setStatus({ kind: 'givenUp' }) }
                    : undefined,
            )}
        />
    );
}
