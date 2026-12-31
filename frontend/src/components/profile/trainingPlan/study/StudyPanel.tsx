import { RequestSnackbar, useRequest } from '@/api/Request';
import { formatTime } from '@/board/pgn/boardTools/underboard/clock/ClockUsage';
import { BlockBoardKeyboardShortcuts } from '@/board/pgn/PgnBoard';
import { UnderboardPgnText } from '@/board/pgn/pgnText/PgnText';
import { TimerContext } from '@/components/timer/TimerContext';
import {
    Check,
    CheckCircle,
    ChevronLeft,
    ChevronRight,
    ContentCopy,
    EditOutlined,
    Pause,
    PlayArrow,
    Undo,
} from '@mui/icons-material';
import {
    Box,
    Button,
    IconButton,
    type IconButtonProps,
    NativeSelect,
    Stack,
    ToggleButton,
    ToggleButtonGroup,
    Tooltip,
    Typography,
} from '@mui/material';
import { useFormatter, useTranslations } from 'next-intl';
import { ReactNode, use, useLayoutEffect, useRef } from 'react';
import { availableStudyModes, chapterOf, neighbours, StudyBook, StudyItem } from './book';
import type { ItemMode } from './courseEditor';
import { LessonCard, LessonControls } from './LessonCard';
import {
    footerButtonSx,
    ReaderTextSettings,
    readerTextStyle,
    useAlwaysShowHints,
    useReaderTextSize,
} from './ReaderTextSettings';
import { StudyMode } from './selectors';
import { SolveStatus } from './SolveBoard';
import { SolveCard, SolveReview } from './SolveCard';
import { StudyBrowseNotice } from './StudyBrowseNotice';
import { StudyTimerNotice } from './StudyTimerNotice';
import { StudySessionState } from './useStudy';

/** The footer shows the same last mark in Read and Solve. */
export interface MarkView {
    /** Allow Undo only for the item that received the last mark. */
    canUndo: boolean;
    /** A mark or undo request is in progress. */
    saving: boolean;
    onUndo: () => void;
}

export type PracticeStatus = SolveStatus | (LessonControls & { kind: 'lesson' });

export interface StudyPanelProps {
    book: StudyBook;
    current: StudyItem;
    /** Absent in browse mode. */
    session?: StudySessionState;
    /** Course previews never save to personal copies. */
    preview?: boolean;
    /** The board shows the student's copy of a course game. */
    hasCopy: boolean;
    /** The author is previewing the stored chapter and has a separate working copy. */
    onOpenCopy?: () => void;
    isDone: boolean;
    status?: PracticeStatus;
    bookContent?: ReactNode;
    /** Replaces the text settings in Book, including the edit button beside them. */
    bookControls?: ReactNode;
    /** The initial mode for this chapter. */
    chapterMode?: ItemMode;
    /** Defaults to the mode inferred from the current status and content. */
    mode?: ItemMode;
    solveReview?: SolveReview;
    practiceExport?: { getPgn: () => string; beforeFinish: boolean };
    /** The last mark recorded without a dialog. Browse mode records none. */
    mark?: MarkView;
    onMarkDone: () => void;
    onSelect: (item: StudyItem) => void;
    onSetMode: (kind: StudyMode['kind']) => void;
    /** Only for members who may edit the chapter's course. */
    onEditChapter?: () => void;
}

function inferMode(
    status: PracticeStatus | undefined,
    bookContent: ReactNode,
    chapterMode: ItemMode | undefined,
): ItemMode {
    if (!status) return bookContent ? 'book' : 'read';
    if (status.kind === 'lesson') return 'lesson';
    return chapterMode === 'memorize' ? 'memorize' : 'solve';
}

export function StudyPanel({
    book,
    current,
    session,
    preview,
    hasCopy,
    onOpenCopy,
    isDone,
    status,
    bookContent,
    bookControls,
    chapterMode = current.kind === 'canonical' ? current.plan.mode : undefined,
    mode = inferMode(status, bookContent, chapterMode),
    solveReview,
    practiceExport,
    mark,
    onMarkDone,
    onSelect,
    onSetMode,
    onEditChapter,
}: StudyPanelProps) {
    const t = useTranslations('study');
    const format = useFormatter();
    const text = useReaderTextSize();
    const [alwaysShowHints, setAlwaysShowHints] = useAlwaysShowHints();
    const chapter = chapterOf(book, current);
    const { prev, next } = neighbours(book, current, session?.done);
    const modes = availableStudyModes(current, chapterMode);
    const lesson = status?.kind === 'lesson' ? status : undefined;
    const inLesson = lesson !== undefined;
    const hints = lesson && {
        always: alwaysShowHints,
        change: (always: boolean) => {
            setAlwaysShowHints(always);
            lesson.send({ type: 'hint', choice: always ? 'auto' : 'hidden' });
        },
    };
    // In Read, Book and Lesson, use the chapter title as the accessible name of the text region.
    const titled = status !== undefined && !inLesson;
    const onNext = next ? () => onSelect(next) : undefined;
    const undo = mark?.canUndo ? mark : undefined;
    const complete =
        status?.kind === 'lesson' ? status.state.phase === 'complete' : status?.kind === 'complete';
    const doneDisabled =
        isDone ||
        Boolean(mark?.saving) ||
        (status !== undefined && status.kind !== 'freePlay' && !complete);

    const footer = useRef<HTMLElement>(null);
    const portal = () =>
        footer.current?.closest<HTMLElement>(':fullscreen, dialog:modal') ?? document.body;
    const markLabel = t(undo ? 'session.undo' : isDone ? 'session.completed' : 'session.done');
    const options = modes.map((value) => ({
        value,
        label:
            value === 'read' || value === 'solve'
                ? t(`solve.${value}`)
                : t(`manage.modes.${value}`),
    }));
    const [firstMode, otherMode] = modes;
    const modeLabel =
        modes.length === 2 &&
        firstMode === 'read' &&
        (otherMode === 'solve' || otherMode === 'memorize' || otherMode === 'lesson')
            ? t(`${otherMode}.modeSwitch`)
            : format.list(
                  options.map(({ label }) => label),
                  { type: 'disjunction' },
              );
    const showCopy =
        !modes.includes('read') &&
        practiceExport &&
        (practiceExport.beforeFinish || complete || status?.kind === 'givenUp');
    const rowRef = useRef<HTMLDivElement>(null);
    const buttonsRef = useRef<HTMLDivElement>(null);
    const showModes = modes.length > 1;
    useLayoutEffect(() => {
        const row = rowRef.current;
        if (!row) return;
        const [timer, navigation, tools] = row.children;
        const buttons = buttonsRef.current;
        const switchBox = buttons?.parentElement;
        const width = (element: Element) => element.getBoundingClientRect().width;
        const fit = () => {
            const rowWidth = width(row);
            if (rowWidth <= 0) return;
            const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
            const besideNavigation = rowWidth - width(navigation) - 2 * gap;
            // Keep measuring the full buttons while the native select replaces them.
            const fullTools =
                width(tools) + (buttons && switchBox ? width(buttons) - width(switchBox) : 0);
            const centered = Math.max(width(timer), fullTools) * 2 <= besideNavigation;
            row.dataset.layout = centered
                ? 'centered'
                : width(timer) + fullTools <= besideNavigation
                  ? 'buttons'
                  : 'select';
        };
        fit();
        const observer = new ResizeObserver(fit);
        for (const element of [row, timer, navigation, tools, buttons, switchBox]) {
            if (element) observer.observe(element, { box: 'border-box' });
        }
        return () => observer.disconnect();
    }, [showModes]);

    const modeSwitch = showModes && (
        <Box sx={{ position: 'relative', display: 'flex', minWidth: 0, maxWidth: '100%' }}>
            <ToggleButtonGroup
                ref={buttonsRef}
                size='small'
                exclusive
                value={mode}
                onChange={(_, kind: StudyMode['kind'] | null) => kind && onSetMode(kind)}
                aria-label={modeLabel}
                data-testid='study-mode-switch'
                sx={{
                    width: 'max-content',
                    whiteSpace: 'nowrap',
                    '[data-layout="select"] &': {
                        position: 'absolute',
                        insetInlineEnd: 0,
                        visibility: 'hidden',
                    },
                }}
            >
                {options.map(({ value, label }) => (
                    <ToggleButton key={value} value={value} data-testid={`study-mode-${value}`}>
                        {label}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
            <NativeSelect
                value={mode}
                onChange={(event) => {
                    const choice = options.find(({ value }) => value === event.target.value);
                    if (choice) onSetMode(choice.value);
                }}
                inputProps={{ 'aria-label': modeLabel }}
                sx={{
                    display: 'none',
                    alignItems: 'stretch',
                    minWidth: 0,
                    fontSize: '0.8125rem',
                    '& .MuiNativeSelect-select': { height: 'auto', lineHeight: 1.5, py: 0.75 },
                    '[data-layout="select"] &': { display: 'inline-flex' },
                    '@media (pointer: coarse)': { minHeight: 44 },
                }}
            >
                {options.map(({ value, label }) => (
                    <option key={value} value={value}>
                        {label}
                    </option>
                ))}
            </NativeSelect>
        </Box>
    );

    const browsing = !session && !preview;
    return (
        <Stack data-testid='study-panel' sx={{ flexGrow: 1, minHeight: 0 }}>
            {(titled || onOpenCopy || hasCopy) && (
                <Stack sx={{ px: 1.5, pt: 1.5, pb: 1, flexShrink: 0 }}>
                    {titled && (
                        <>
                            <Typography variant='subtitle1' sx={{ fontWeight: 500 }} noWrap>
                                {current.name}
                            </Typography>
                            <Typography variant='body2' sx={{ color: 'text.secondary' }} noWrap>
                                {chapter && chapter.name !== current.name
                                    ? chapter.name
                                    : book.title}
                            </Typography>
                        </>
                    )}
                    {onOpenCopy && (
                        <Stack
                            direction='row'
                            sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap' }}
                        >
                            <Typography variant='caption' color='text.secondary'>
                                {t('edit.savedPreview')}
                            </Typography>
                            <Button size='small' onClick={onOpenCopy}>
                                {t('edit.openCopy')}
                            </Button>
                        </Stack>
                    )}
                    {hasCopy && (
                        <Typography
                            variant='caption'
                            sx={{ color: 'dojoOrange.main' }}
                            data-testid='study-your-copy'
                        >
                            {t('yourCopy')}
                        </Typography>
                    )}
                </Stack>
            )}
            <Stack
                role={titled ? undefined : 'region'}
                aria-label={titled ? undefined : current.name}
                sx={{ flex: '1 1 6rem', minHeight: browsing ? '6rem' : 0 }}
                style={mode === 'book' ? undefined : readerTextStyle(text)}
            >
                {status?.kind === 'lesson' ? (
                    <LessonCard
                        state={status.state}
                        send={status.send}
                        page={status.page}
                        hasPrevious={status.hasPrevious}
                        review={status.review}
                        alwaysShowHints={alwaysShowHints}
                        onNext={onNext}
                        onRead={modes.includes('read') ? () => onSetMode('read') : undefined}
                    />
                ) : status ? (
                    <SolveCard
                        memorize={mode === 'memorize'}
                        status={status}
                        review={solveReview ?? { kind: 'read', open: () => onSetMode('read') }}
                    />
                ) : (
                    (bookContent ?? <UnderboardPgnText textSize={text.size} />)
                )}
            </Stack>
            {browsing && (
                // In a short panel the notice scrolls and leaves room for the text above it.
                <Box sx={{ mx: 1.5, mb: 1, minHeight: 0, overflowY: 'auto' }}>
                    <StudyBrowseNotice />
                </Box>
            )}
            <Box
                component='footer'
                ref={footer}
                data-testid='study-footer'
                sx={{
                    flexShrink: 0,
                    borderTop: 1,
                    borderColor: 'divider',
                    containerType: 'inline-size',
                    containerName: 'study-footer',
                }}
            >
                <Box
                    ref={rowRef}
                    sx={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        columnGap: 1,
                        rowGap: 0.5,
                        mx: 1.5,
                        py: 0.5,
                        minHeight: 56,
                        '&[data-layout="centered"]': {
                            display: 'grid',
                            gridTemplateColumns: '1fr max-content 1fr',
                        },
                        '@container study-footer (max-width: 660px)': { columnGap: 0, mx: 0.5 },
                        '@container study-footer (max-width: 380px)': { mx: 0.25 },
                        '@container study-footer (max-width: 340px)': {
                            mx: 0,
                            '& .MuiIconButton-root': { p: 0.5 },
                            '& .MuiButton-startIcon': { mx: 0 },
                            '& .MuiIconButton-sizeSmall': { width: 26, p: 0.25 },
                        },
                    }}
                >
                    <Box sx={{ width: 'max-content', whiteSpace: 'nowrap' }}>
                        {session?.timer.kind === 'attached' && (
                            <TimerButton taskId={session.task.id} />
                        )}
                        {session && session.timer.kind !== 'attached' && (
                            <StudyTimerNotice session={session} container={portal} />
                        )}
                    </Box>
                    <Stack
                        direction='row'
                        sx={{
                            alignItems: 'center',
                            gap: 0.5,
                            '@container study-footer (max-width: 660px)': { gap: 0 },
                        }}
                    >
                        {!inLesson && (
                            <FooterAction
                                label={t('session.previous')}
                                container={portal}
                                onClick={() => prev && onSelect(prev)}
                                disabled={!prev}
                                data-testid='study-prev'
                            >
                                <ChevronLeft />
                            </FooterAction>
                        )}
                        {session && (
                            <FooterAction
                                label={markLabel}
                                container={portal}
                                onClick={undo ? undo.onUndo : onMarkDone}
                                disabled={undo ? undo.saving : doneDisabled}
                                data-testid={undo ? 'study-undo-mark' : 'study-mark-done'}
                                sx={{
                                    borderRadius: 1,
                                    border: 1,
                                    borderColor: undo ? 'success.main' : 'divider',
                                    color: undo ? 'success.contrastText' : 'primary.main',
                                    bgcolor: undo ? 'success.main' : undefined,
                                    '&:hover': { bgcolor: undo ? 'success.dark' : 'action.hover' },
                                    '&.Mui-disabled': isDone
                                        ? { color: 'success.main', borderColor: 'success.main' }
                                        : { borderColor: 'divider' },
                                }}
                            >
                                {undo ? <Undo /> : isDone ? <CheckCircle /> : <Check />}
                            </FooterAction>
                        )}
                        {!inLesson && (
                            <FooterAction
                                label={t('session.next')}
                                container={portal}
                                onClick={onNext}
                                disabled={!onNext}
                                data-testid={undo && onNext ? 'study-mark-next' : 'study-next'}
                            >
                                <ChevronRight />
                            </FooterAction>
                        )}
                    </Stack>
                    <Stack
                        direction='row'
                        sx={{
                            width: 'max-content',
                            // Wrap only when the tools need more than a full row to themselves.
                            maxWidth: '100%',
                            flexWrap: 'wrap',
                            justifyContent: 'flex-end',
                            marginInlineStart: 'auto',
                            // The board's resize handle occupies the bottom-right corner in Read.
                            pr: mode === 'read' ? '1.5rem' : 0,
                            alignItems: 'stretch',
                            gap: 0.75,
                            '@container study-footer (max-width: 660px)': { gap: 0.5 },
                        }}
                    >
                        {showCopy && <PracticeCopyButton getPgn={practiceExport.getPgn} />}
                        {bookControls}
                        {mode !== 'book' && (
                            <>
                                <EditChapterButton onClick={onEditChapter} container={portal} />
                                <ReaderTextSettings {...text} hints={hints} container={portal} />
                            </>
                        )}
                        {modeSwitch}
                    </Stack>
                </Box>
            </Box>
        </Stack>
    );
}

function FooterAction({
    label,
    container,
    ...props
}: IconButtonProps & { label: string; container: () => HTMLElement }) {
    return (
        <Tooltip title={label} slotProps={{ popper: { container } }}>
            <span style={{ display: 'inline-flex' }}>
                <IconButton aria-label={label} {...props} />
            </span>
        </Tooltip>
    );
}

/** Omit onClick for members without edit access. */
export function EditChapterButton({
    onClick,
    container,
}: {
    onClick?: () => void;
    container: () => HTMLElement;
}) {
    const t = useTranslations('study.edit');
    if (!onClick) return null;
    return (
        <FooterAction
            label={t('start')}
            container={container}
            size='small'
            color='primary'
            // Otherwise the board's Enter shortcut cancels the press.
            className={BlockBoardKeyboardShortcuts}
            onClick={onClick}
            sx={footerButtonSx}
        >
            <EditOutlined fontSize='small' />
        </FooterAction>
    );
}

function PracticeCopyButton({ getPgn }: { getPgn: () => string }) {
    const t = useTranslations();
    const request = useRequest<string>();
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(getPgn());
            request.onSuccess(t('help.chat.copied'));
        } catch (error) {
            request.onFailure(error);
        }
    };
    return (
        <>
            <IconButton
                size='small'
                onClick={copy}
                aria-label={t('analysisBoard.boardButtons.copyPgn')}
                title={t('analysisBoard.boardButtons.copyPgn')}
                sx={{ alignSelf: 'center' }}
            >
                <ContentCopy fontSize='small' />
            </IconButton>
            <RequestSnackbar request={request} showSuccess onCloseError={request.reset} />
        </>
    );
}

/** Keep the action in the accessible name when the button shows elapsed time. */
function TimerButton({ taskId }: { taskId: string }) {
    const t = useTranslations('study.session');
    const timer = use(TimerContext);
    const time = formatTime(timer.timerSeconds);
    const clock = (
        <Box component='span' sx={{ fontVariantNumeric: 'tabular-nums', fontKerning: 'none' }}>
            {time}
        </Box>
    );

    if (timer.isRunning) {
        return (
            <Button
                color='warning'
                startIcon={<Pause />}
                onClick={() => timer.onPause(taskId)}
                aria-label={t('pauseTimer', { time })}
                data-testid='study-pause-timer'
                sx={{ alignSelf: 'flex-start' }}
            >
                {clock}
            </Button>
        );
    }
    const label = timer.timerSeconds > 0 ? t('resumeTimer', { time }) : t('startTimer');
    return (
        <Button
            color='warning'
            startIcon={<PlayArrow />}
            onClick={() => timer.onStart(taskId)}
            aria-label={label}
            data-testid='study-start-timer'
            sx={{ alignSelf: 'flex-start' }}
        >
            {timer.timerSeconds > 0 ? clock : label}
        </Button>
    );
}
