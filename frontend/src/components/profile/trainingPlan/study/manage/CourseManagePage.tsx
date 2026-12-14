'use client';

import { useApi } from '@/api/Api';
import { useRequirements } from '@/api/cache/requirements';
import { readCourseRequestError } from '@/api/courseApi';
import { useAuth } from '@/auth/Auth';
import { isStaticVideoPage } from '@/coep/staticVideoPages';
import { Link } from '@/components/navigation/Link';
import { isRequirement } from '@/database/requirement';
import { ALL_COHORTS, isFree, User } from '@/database/user';
import { useRouter } from '@/hooks/useRouter';
import LoadingPage from '@/loading/LoadingPage';
import {
    ArrowBack,
    Check,
    Close,
    MenuBookOutlined,
    Tune,
    ViewListOutlined,
    Visibility,
    WebOutlined,
} from '@mui/icons-material';
import {
    Alert,
    Box,
    Button,
    Container,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    IconButton,
    Stack,
    Tab,
    Tabs,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useNavigationGuard } from 'next-navigation-guard';
import { useSearchParams } from 'next/navigation';
import {
    useCallback,
    useEffect,
    useEffectEvent,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import { CourseCover } from '../CourseCover';
import {
    canEditCourse,
    CourseEditor,
    CourseRef,
    courseStore,
    deleteCourse,
    EditError,
    EditOp,
    ItemId,
    SectionId,
} from '../courseEditor';
import { courseManageHref } from '../courseParts';
import { taskCohort, taskTitle } from '../selectors';
import { AddChaptersDialog } from './AddChaptersDialog';
import { DraftCounter, FieldDraft } from './CommitField';
import { ContentPreview } from './ContentPreview';
import { ContentsCard } from './ContentsCard';
import { type AboutDraftKey } from './CourseAboutCard';
import { manageCourses } from './courseGroup';
import { Actions, CourseNotice, NoticeAlert, saveLabel } from './CourseNotice';
import { CourseProfile, type Assignment } from './CourseProfile';
import { DeleteCourseButton } from './DeleteCourseButton';
import { LinkButton } from './LinkButton';
import { LivePreview } from './LivePreview';
import { SelectedItemCard } from './SelectedItemCard';
import { retire } from './sessionHandoff';
import { SettingsCard } from './SettingsCard';
import { SettingsPreview } from './SettingsPreview';
import { useCourseSessions } from './useCourseSession';

const OVERVIEW = '/study';
type FieldTarget = 'course' | { item: ItemId } | { section: SectionId };

export function CourseManagePage({ courseRef }: { courseRef: CourseRef }) {
    const taskId = useSearchParams()?.get('task');
    return taskId ? (
        <AssignedCourse courseRef={courseRef} taskId={taskId} />
    ) : (
        <OpenManage courses={[courseRef]} required={courseRef} />
    );
}

function AssignedCourse({ courseRef, taskId }: { courseRef: CourseRef; taskId: string }) {
    const { user } = useAuth();
    const { requirements, request, isLoaded } = useRequirements(ALL_COHORTS, false);
    const task =
        user?.customTasks?.find((entry) => entry.id === taskId) ??
        requirements.find((entry) => entry.id === taskId);
    if (!task && !isLoaded && !request.isFailure()) return <LoadingPage />;
    const refs = (task?.material ?? []).flatMap((m) =>
        m.kind === 'COURSE' ? [{ type: m.courseType, id: m.courseId }] : [],
    );
    const courses = refs.filter(
        (r, i) => refs.findIndex((other) => other.id === r.id && other.type === r.type) === i,
    );
    const inTask =
        courses.length > 1 &&
        courses.length === task?.material?.length &&
        courses.some((r) => r.id === courseRef.id && r.type === courseRef.type);
    const cohort = task && user ? taskCohort(task, user) : '';
    const description =
        task && isRequirement(task) && isFree(user)
            ? task.freeDescription || task.description
            : task?.description;
    return (
        <OpenManage
            assignment={
                inTask && task
                    ? {
                          title: taskTitle(task, cohort),
                          category: isRequirement(task) ? task.category : undefined,
                          cohort,
                          description: description?.replaceAll(
                              '{{count}}',
                              String(task.counts[cohort] ?? task.counts[ALL_COHORTS] ?? 0),
                          ),
                      }
                    : undefined
            }
            courses={inTask ? courses : [courseRef]}
            required={courseRef}
            taskId={inTask ? taskId : undefined}
        />
    );
}

function OpenManage({
    courses,
    required,
    taskId,
    assignment,
}: {
    assignment?: Assignment;
    courses: CourseRef[];
    required: CourseRef;
    taskId?: string;
}) {
    const t = useTranslations('study.manage');
    const opening = useCourseSessions(courses, false, required);

    if (opening.status === 'loading') return <LoadingPage />;
    if (opening.status === 'failed') {
        return (
            <Container maxWidth='xl' sx={{ py: 4 }}>
                <Stack sx={{ gap: 2, alignItems: 'flex-start' }}>
                    <Typography data-testid='course-open-failed'>
                        {t(`openFailed.${opening.error}`)}
                    </Typography>
                    <Button startIcon={<ArrowBack />} component={Link} href={OVERVIEW}>
                        {t('back')}
                    </Button>
                </Stack>
            </Container>
        );
    }
    return (
        <ManageView
            editors={opening.editors}
            incomplete={opening.incomplete}
            taskId={taskId}
            assignment={assignment}
        />
    );
}

const tabs = {
    content: ViewListOutlined,
    profile: WebOutlined,
    contents: MenuBookOutlined,
    settings: Tune,
};
type ManageTab = keyof typeof tabs;

function ManageView({
    editors,
    incomplete,
    taskId,
    assignment,
}: {
    assignment?: Assignment;
    editors: CourseEditor[];
    incomplete: boolean;
    taskId?: string;
}) {
    const editor = editors[0];
    const group = useMemo(() => manageCourses(editors), [editors]);
    const t = useTranslations('study.manage');
    const api = useApi();
    const { user } = useAuth();
    const router = useRouter();
    const { outline, save, stored, states } = useSyncExternalStore(
        group.subscribe,
        group.getState,
        group.getState,
    );
    const [current, setCurrent] = useState<ItemId>();
    const [checked, setChecked] = useState<ItemId[]>([]);
    const [adding, setAdding] = useState<{ section?: SectionId }>();
    const [advanced, setAdvanced] = useState(false);
    const params = useSearchParams();
    const [tab, setTab] = useState<ManageTab>(() => {
        const value = params?.get('tab');
        return value && Object.hasOwn(tabs, value) ? (value as ManageTab) : 'content';
    });
    const [expanded, setExpanded] = useState(false);
    const [pendingCover, setPendingCover] = useState<string | null>();
    const [activeItem, setActiveItem] = useState<ItemId>();
    const [returnScroll] = useState(() => Number(params?.get('scroll')));
    useLayoutEffect(() => {
        if (!Number.isFinite(returnScroll) || returnScroll <= 0) return;
        const frame = requestAnimationFrame(() =>
            window.scrollTo({ top: returnScroll, behavior: 'instant' }),
        );
        return () => cancelAnimationFrame(frame);
    }, [returnScroll]);
    const [refusal, setRefusal] = useState<EditError>();
    const deleting = useRef<ReturnType<typeof deleteCourse>>(undefined);
    const [readerFailure, setReaderFailure] = useState<'notFound' | 'blocked' | 'unavailable'>();
    const checkReader = useEffectEvent(async (opening: boolean) => {
        if (deleting.current) {
            const result = await deleting.current;
            if (result.ok || result.error === 'notFound') return 'notFound';
        }
        try {
            const responses = await Promise.all(editors.map((e) => courseStore.load(api, e.ref)));
            return responses.some((response) => response.isBlocked) ? 'blocked' : undefined;
        } catch (error) {
            const status = readCourseRequestError(error)?.status;
            if (status === 404) return 'notFound';
            if (status === 403) return 'blocked';
            // Keep the editor open if the initial cache read fails temporarily.
            return opening ? undefined : 'unavailable';
        }
    });
    useEffect(() => {
        if (!stored) return;
        let latest = 0;
        const check = (opening: boolean) => {
            const change = ++latest;
            void checkReader(opening).then((failure) => {
                if (change === latest) setReaderFailure(failure);
            });
        };
        const stops = editors.map((e) => courseStore.subscribe(e.ref, () => check(false)));
        // Direct links bypass the Reader, so load the course here to detect deletion.
        check(true);
        return () => {
            latest++;
            for (const stop of stops) stop();
        };
    }, [editors, stored]);
    const gone = save.status === 'blocked' && save.reason.kind === 'notFound';
    const unavailable = gone ? 'notFound' : readerFailure;
    const exists = stored && !unavailable;
    const readerHref = exists ? `/study/course/${outline.ref.type}/${outline.ref.id}` : undefined;
    const baseHref = readerHref && (taskId ? `/study/${encodeURIComponent(taskId)}` : readerHref);
    const previewHref = (view: 'contents' | 'read', item?: string, scroll = 0) => {
        if (!baseHref) return;
        const target = new URLSearchParams({ view });
        if (item) target.set('item', item);
        const back = courseManageHref(outline.ref, taskId);
        const location = new URLSearchParams({ tab });
        if (scroll > 0) location.set('scroll', String(Math.round(scroll)));
        target.set('preview', back + (taskId ? '&' : '?') + location.toString());
        return `${baseHref}?${target}`;
    };
    const editable = states.every(({ outline }) =>
        canEditCourse(user, { ...outline.ref, owner: outline.owner }),
    );
    const mayEditCourseProfile =
        !incomplete && (outline.family === 'dojo' || outline.owner === user?.username);
    const items = outline.sections.flatMap((section) => section.items);
    const currentItem = items.find((view) => view.id === current);
    const currentSource = currentItem && group.itemOwner(currentItem.id);
    const chapterHref =
        exists && currentSource
            ? `/study/course/${currentSource.ref.type}/${currentSource.ref.id}`
            : undefined;
    const present = new Set(items.map((view) => view.id));
    const checkedHere = checked.filter((id) => present.has(id));

    const [asking, setAsking] = useState(false);
    const decision = useRef<((leave: boolean) => void) | undefined>(undefined);
    useEffect(() => () => decision.current?.(false), []);
    const apply = (op: EditOp) => {
        if (incomplete && (op.type === 'moveItems' || op.type === 'moveSection')) {
            const error: EditError = {
                kind: 'invalid',
                reason: 'partialOrder',
                message: t('partial'),
            };
            setRefusal(error);
            return { ok: false as const, error };
        }
        const result = group.apply(op);
        setRefusal(result.ok ? undefined : result.error);
        return result;
    };
    // Moving focus to the leave dialog must not commit the draft the user might discard.
    const commitField = (op: EditOp) => !asking && editable && apply(op).ok;

    const [fieldDrafts, setFieldDrafts] = useState(
        new Map<string, { target: FieldTarget; text: string }>(),
    );
    const removed = [...fieldDrafts].filter(([, { target }]) => {
        if (target === 'course') return false;
        return 'item' in target
            ? !present.has(target.item)
            : !outline.sections.some((section) => section.id === target.section);
    });
    if (removed.length) {
        const remaining = new Map(fieldDrafts);
        for (const [key] of removed) remaining.delete(key);
        setFieldDrafts(remaining);
        const { target } = removed[0][1];
        if (target !== 'course') {
            setRefusal(
                'item' in target
                    ? { kind: 'missingItem', ...target }
                    : { kind: 'missingSection', ...target },
            );
        }
    }
    const draftFor = (
        target: FieldTarget,
        field: 'name' | 'description' | 'tasks' | AboutDraftKey,
    ): FieldDraft => {
        const key = JSON.stringify([target, field]);
        return {
            text: fieldDrafts.get(key)?.text,
            change: (text) =>
                setFieldDrafts((old) => {
                    if (old.get(key)?.text === text) return old;
                    const updated = new Map(old);
                    if (text === undefined) updated.delete(key);
                    else updated.set(key, { target, text });
                    return updated;
                }),
        };
    };
    const [dialogDrafts, setDialogDrafts] = useState(0);
    const countDraft = useCallback(() => {
        setDialogDrafts((n) => n + 1);
        return () => setDialogDrafts((n) => n - 1);
    }, []);
    const drafts = fieldDrafts.size + dialogDrafts;
    const shown = drafts > 0 && save.status === 'saved' ? { status: 'unsaved' as const } : save;
    const label = saveLabel(t, shown);
    const unsaved = shown.status !== 'saved';
    const pendingDrafts = useRef(drafts);
    useLayoutEffect(() => {
        pendingDrafts.current = drafts;
    }, [drafts]);

    // The browser handles confirmation for full page loads, including video links.
    useEffect(() => {
        if (!unsaved) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [unsaved]);

    const confirm = useCallback(async () => {
        const settled = await group.flush();
        // The server may have saved the change before the request failed. The session will retry.
        if (settled.status === 'failed') return false;
        if (settled.status === 'saved' && pendingDrafts.current === 0) return true;
        if (decision.current) return false;
        return new Promise<boolean>((resolve) => {
            decision.current = resolve;
            setAsking(true);
        });
    }, [group]);
    const navigatingAfterDiscard = useRef(false);
    useNavigationGuard({
        enabled: ({ to, type }) =>
            !navigatingAfterDiscard.current &&
            unsaved &&
            type !== 'beforeunload' &&
            (type === 'popstate' ||
                (to.startsWith('/') && !to.startsWith('//') && !isStaticVideoPage(to))),
        confirm,
    });
    const answer = (leave: boolean) => {
        if (leave) editors.forEach(retire);
        decision.current?.(leave);
        decision.current = undefined;
        setAsking(false);
    };
    const leaveDialog = (
        <Dialog open={asking} onClose={() => answer(false)}>
            <DialogTitle>{t('leaveUnsaved.title')}</DialogTitle>
            <DialogContent>
                <DialogContentText>{t('leaveUnsaved.body')}</DialogContentText>
            </DialogContent>
            <DialogActions>
                <Button onClick={() => answer(false)}>{t('leaveUnsaved.stay')}</Button>
                <Button color='error' onClick={() => answer(true)}>
                    {t('leaveUnsaved.leave')}
                </Button>
            </DialogActions>
        </Dialog>
    );

    const leaveTo = async (href: string) => {
        const settled = await group.flush();
        if (settled.status !== 'saved' || pendingDrafts.current > 0) return;
        editors.forEach(retire);
        router.push(href);
    };
    const leave = () => void leaveTo(OVERVIEW);
    const follow = (href: string) => void leaveTo(href);
    const discard = () => {
        editors.forEach(retire);
        navigatingAfterDiscard.current = true;
        try {
            router.push(OVERVIEW);
        } finally {
            navigatingAfterDiscard.current = false;
        }
    };

    const deleteUser = !taskId && outline.family === 'personal' && exists ? user : undefined;
    const removeCourse = async (user: User) => {
        // A pending write could recreate the course after deletion if the course has no revision.
        const settled = await group.flush();
        if (settled.status === 'failed') return { ok: false, error: 'savePending' } as const;
        const request = deleteCourse({ api, user }, outline.ref);
        deleting.current = request;
        try {
            return await request;
        } finally {
            deleting.current = undefined;
        }
    };

    if (!editable) {
        return (
            <Container maxWidth='xl' sx={{ py: 3 }} data-testid='course-manage-page'>
                <Stack direction='row' sx={{ alignItems: 'center', gap: 2, mb: 2 }}>
                    <Button
                        startIcon={<ArrowBack />}
                        onClick={() => router.push(OVERVIEW)}
                        sx={{ flexShrink: 0 }}
                    >
                        {t('back')}
                    </Button>
                    <Typography variant='h6' noWrap>
                        {outline.settings.name || t('untitled')}
                    </Typography>
                </Stack>
                <NoticeAlert
                    title={t('readOnly.title')}
                    body={[
                        unavailable
                            ? t(`openFailed.${unavailable}`)
                            : t(exists ? 'readOnly.body' : 'readOnly.neverSaved'),
                        unsaved && t('readOnly.unsaved'),
                    ]
                        .filter(Boolean)
                        .join(' ')}
                    actions={
                        <Actions>
                            <LinkButton
                                href={baseHref && `${baseHref}?view=read`}
                                onFollow={(href) => router.push(href)}
                                variant='outlined'
                                startIcon={<Visibility />}
                            >
                                {t('readOnly.read')}
                            </LinkButton>
                            {deleteUser && (
                                <DeleteCourseButton
                                    name={outline.settings.name}
                                    chapters={items.length}
                                    label={t('settings.delete')}
                                    variant='outlined'
                                    onDelete={() => removeCourse(deleteUser)}
                                    onDeleted={discard}
                                />
                            )}
                        </Actions>
                    }
                />
                {leaveDialog}
            </Container>
        );
    }

    const openPreview = (view: 'contents' | 'read', id?: ItemId) => {
        const href = previewHref(view, items.find((item) => item.id === id)?.key, window.scrollY);
        if (href) follow(href);
    };
    const controls = (page: ManageTab) => ({
        expanded: expanded && tab === page,
        onExpand: setExpanded,
    });
    const chooseTab = (next: ManageTab) => {
        setExpanded(false);
        setTab(next);
        window.scrollTo({ top: 0 });
    };
    const closeChapter = () => setCurrent(undefined);
    const untitled = t('untitledChapter');
    const onCopy = (ids: ItemId[]) => {
        const result = group.copy(ids, (name) => t('copyTitle', { name }), untitled);
        setRefusal(result.ok ? undefined : result.error);
        if (result.ok) setChecked([]);
    };
    const onCopySection = (id: SectionId) => {
        const section = outline.sections.find((s) => s.id === id);
        if (!section) return;
        const result = group.copySection(section, t('copyTitle', { name: section.name }), untitled);
        setRefusal(result.ok ? undefined : result.error);
    };
    const titleDraft = draftFor('course', 'name');
    const notice = editors.map((source, i) => (
        <CourseNotice
            key={i}
            editor={source}
            state={states[i]}
            refusal={i === 0 ? refusal : undefined}
            onDismissRefusal={() => setRefusal(undefined)}
            onDiscard={discard}
        />
    ));
    return (
        <DraftCounter.Provider value={countDraft}>
            <Container
                maxWidth={false}
                sx={{
                    maxWidth: tab === 'content' ? 1560 : 1328,
                    py: { xs: 1.5, md: 3.5 },
                    '--manage-tools-top': {
                        xs: '48px',
                        md: 'calc(var(--navbar-height, 75px) + 52px)',
                    },
                }}
                data-testid='course-manage-page'
            >
                <Stack
                    direction='row'
                    sx={{ gap: { xs: 1, md: 2 }, alignItems: 'center', flexWrap: 'wrap', mb: 1.5 }}
                >
                    <IconButton
                        aria-label={t('back')}
                        title={t('back')}
                        onClick={leave}
                        sx={{ ml: -1 }}
                    >
                        <ArrowBack />
                    </IconButton>
                    <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
                        <CourseCover
                            src={
                                pendingCover === undefined
                                    ? outline.coverUrl
                                    : (pendingCover ?? undefined)
                            }
                            kind={outline.settings.kind}
                            size={{ xs: 48, md: 72 }}
                        />
                    </Box>
                    <Box sx={{ flex: '1 1 190px', minWidth: 0 }}>
                        <Typography
                            variant='h5'
                            component='h1'
                            sx={{
                                fontWeight: 600,
                                fontSize: { xs: 23, md: 30 },
                                letterSpacing: '-0.02em',
                                overflowWrap: 'anywhere',
                            }}
                        >
                            {titleDraft.text || outline.settings.name || t('untitled')}
                        </Typography>
                        <Typography variant='body2' color='text.secondary'>
                            {t('sectionCount', { count: outline.sections.length })} ·{' '}
                            {t('contents.count', { count: items.length })}
                        </Typography>
                    </Box>
                    <Stack
                        direction='row'
                        sx={{
                            alignItems: 'center',
                            gap: { xs: 1, sm: 2 },
                            ml: 'auto',
                            '& .MuiButton-root': { textTransform: 'none' },
                        }}
                    >
                        <Typography
                            variant='body2'
                            sx={{ color: label.warn ? 'warning.main' : 'text.secondary' }}
                            role='status'
                            data-testid='course-save-state'
                        >
                            {exists || unsaved ? label.text : ''}
                        </Typography>
                        {tab === 'profile' ? (
                            <Button
                                disabled={!exists}
                                variant='outlined'
                                startIcon={<Visibility />}
                                onClick={() => setExpanded(true)}
                            >
                                {t('preview')}
                            </Button>
                        ) : (
                            <LinkButton
                                href={previewHref(tab === 'contents' ? 'contents' : 'read')}
                                onFollow={() =>
                                    openPreview(tab === 'contents' ? 'contents' : 'read')
                                }
                                variant='outlined'
                                startIcon={<Visibility />}
                            >
                                {t('preview')}
                            </LinkButton>
                        )}
                        <Button variant='contained' startIcon={<Check />} onClick={leave}>
                            {t('done')}
                        </Button>
                    </Stack>
                </Stack>
                <Tabs
                    value={tab}
                    onChange={(_, next: ManageTab) => chooseTab(next)}
                    aria-label={t('navigation')}
                    variant='scrollable'
                    scrollButtons='auto'
                    sx={{
                        position: 'sticky',
                        top: { xs: 0, md: 'var(--navbar-height, 75px)' },
                        zIndex: 3,
                        bgcolor: 'background.default',
                        boxShadow: 'inset 0 -1px var(--mui-palette-divider)',
                        mb: 2,
                        '& .MuiTab-root': {
                            minHeight: { xs: 48, md: 52 },
                            px: { xs: 1, sm: 2 },
                            minWidth: 0,
                            textTransform: 'none',
                            fontSize: { xs: 13, sm: 15 },
                        },
                        '& .MuiTab-icon': { display: { xs: 'none', sm: 'inline-block' } },
                    }}
                >
                    {Object.entries(tabs).map(([key, Icon]) => (
                        <Tab
                            key={key}
                            value={key}
                            id={`manage-${key}-tab`}
                            aria-controls={`manage-${key}`}
                            icon={<Icon fontSize='small' />}
                            iconPosition='start'
                            label={t(`tabs.${key as ManageTab}`)}
                        />
                    ))}
                </Tabs>
                {incomplete && (
                    <Alert severity='warning' sx={{ mb: 2 }}>
                        {t('partial')}
                    </Alert>
                )}
                {readerFailure && !gone && (
                    <Alert severity='warning' variant='outlined'>
                        {t(`openFailed.${readerFailure}`)}
                    </Alert>
                )}
                {!currentItem && notice}
                <Box
                    role='tabpanel'
                    id='manage-content'
                    aria-labelledby='manage-content-tab'
                    hidden={tab !== 'content'}
                >
                    <LivePreview
                        {...controls('content')}
                        wide
                        preview={
                            tab === 'content' && (
                                <ContentPreview
                                    outline={outline}
                                    activeItem={current ?? checkedHere.at(-1) ?? activeItem}
                                    onOpenItem={
                                        baseHref ? (id) => openPreview('read', id) : undefined
                                    }
                                />
                            )
                        }
                    >
                        <ContentsCard
                            onFocusItem={setActiveItem}
                            outline={outline}
                            checked={checkedHere}
                            onCheck={setChecked}
                            onSelectItem={setCurrent}
                            onAddChapters={(section) => setAdding({ section })}
                            onCopy={onCopy}
                            onCopySection={onCopySection}
                            apply={apply}
                        />
                    </LivePreview>
                </Box>
                {(['profile', 'contents'] as const).map((page) => (
                    <Box
                        key={page}
                        role='tabpanel'
                        id={`manage-${page}`}
                        aria-labelledby={`manage-${page}-tab`}
                        hidden={tab !== page}
                    >
                        <CourseProfile
                            page={page}
                            {...controls(page)}
                            assignment={assignment}
                            onContents={baseHref ? () => openPreview('contents') : undefined}
                            outline={outline}
                            apply={apply}
                            commitField={commitField}
                            draftFor={(field) => draftFor('course', field)}
                            pendingCover={pendingCover}
                            setPendingCover={setPendingCover}
                            setCover={
                                mayEditCourseProfile ? (image) => editor.setCover(image) : undefined
                            }
                        />
                    </Box>
                ))}
                <Box
                    role='tabpanel'
                    id='manage-settings'
                    aria-labelledby='manage-settings-tab'
                    hidden={tab !== 'settings'}
                >
                    <LivePreview
                        {...controls('settings')}
                        preview={
                            tab === 'settings' && (
                                <SettingsPreview outline={outline} draftFor={draftFor} />
                            )
                        }
                    >
                        <SettingsCard
                            outline={outline}
                            apply={apply}
                            commitField={commitField}
                            draftFor={draftFor}
                            onDelete={deleteUser && (() => removeCourse(deleteUser))}
                            onDeleted={discard}
                        />
                    </LivePreview>
                </Box>
                {currentItem && (
                    <Dialog
                        open
                        fullWidth
                        maxWidth='xs'
                        onClose={closeChapter}
                        aria-label={t('selected.title')}
                    >
                        <IconButton
                            size='small'
                            aria-label={t('close')}
                            onClick={closeChapter}
                            sx={{ position: 'absolute', right: 12, top: 14 }}
                        >
                            <Close />
                        </IconButton>
                        {notice}
                        <SelectedItemCard
                            item={currentItem}
                            section={currentSource
                                ?.getState()
                                .outline.sections.find((s) =>
                                    s.items.some((i) => i.key === currentItem.key),
                                )}
                            course={currentSource?.getState().outline.settings ?? outline.settings}
                            fieldDraft={draftFor({ item: currentItem.id }, 'name')}
                            apply={commitField}
                            readerHref={chapterHref}
                            onFollow={follow}
                        />
                    </Dialog>
                )}
                {adding && (
                    <AddChaptersDialog
                        advanced={advanced}
                        onAdvancedChange={setAdvanced}
                        initialSection={adding.section}
                        editor={group.importer}
                        outline={outline}
                        onClose={() => setAdding(undefined)}
                        onAdded={() => setChecked([])}
                    />
                )}
                {leaveDialog}
            </Container>
        </DraftCounter.Provider>
    );
}
