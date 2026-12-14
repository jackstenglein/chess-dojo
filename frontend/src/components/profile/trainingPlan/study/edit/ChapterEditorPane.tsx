import { useAuth } from '@/auth/Auth';
import PgnBoard, { BlockBoardKeyboardShortcuts, PgnBoardSlots } from '@/board/pgn/PgnBoard';
import { EngineControlContext } from '@/board/pgn/pgnText/engine/EngineControl';
import EngineSection from '@/board/pgn/pgnText/engine/EngineSection';
import { UnderboardPgnText } from '@/board/pgn/pgnText/PgnText';
import { GameContext } from '@/context/useGame';
import PgnErrorBoundary from '@/games/view/PgnErrorBoundary';
import LoadingPage from '@/loading/LoadingPage';
import { Chess } from '@jackstenglein/chess';
import { MenuBook, Visibility } from '@mui/icons-material';
import { Box, Button, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import {
    Ref,
    useCallback,
    useEffect,
    useImperativeHandle,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { inheritedMode } from '../book';
import {
    BoundBoard,
    CourseEditor,
    CourseOutline,
    CourseRef,
    EditError,
    EditOp,
    EditorState,
    ItemPlan,
    ItemView,
} from '../courseEditor';
import { CommitField, DraftCounter, useDirtyDraft } from '../manage/CommitField';
import { CourseNotice } from '../manage/CourseNotice';
import { ItemOfferedModesSelect } from '../manage/ItemOfferedModesSelect';
import { ModeSelect, SideSelect } from '../manage/ItemSelects';
import { useCourseSession, useEditorState } from '../manage/useCourseSession';
import { StudyBoardActions } from '../StudyBoardActions';
import { AvailableModesHelp, HelpButton, OpensInHelp } from './ChapterHelp';
import { ChapterTextProvider } from './ChapterText';
import { LessonSteps, PositionNavigation } from './LessonSteps';
import { RecoveredDraft, useManualDraft } from './ManualDraft';
import { SectionSettingsPane, SectionTarget } from './SectionSettingsPane';
import { StudentPreview } from './StudentPreview';

export interface ChapterEditorHandle {
    /**
     * Before leaving a chapter, ask the author to save, discard or stay if edits are pending.
     * Resolve false if the author stays or the save fails.
     */
    flush: () => Promise<boolean>;
}

interface ChapterEditorProps {
    courseRef: CourseRef;
    itemKey: string;
    /** Open the lesson editor without changing the chapter's inherited mode. */
    lessonPreview?: boolean;
    /** Show the settings of this catalog chapter in place of the item's fields. */
    sectionTarget?: SectionTarget;
    onCloseSection?: () => void;
    /** Receives the saved chapter, or nothing if the chapter is the same as when it opened. */
    onClose: (savedItem?: ItemView) => void;
    onDirtyChange?: (dirty: boolean) => void;
    ref?: Ref<ChapterEditorHandle>;
}

const BOARD_SLOTS: PgnBoardSlots = { boardButtons: <StudyBoardActions /> };
const AUTHOR_GAME = { isOwner: true, silentUnsaved: true };
/** Hide the Preview label to keep the footer on one row. */
const NARROW_FOOTER = '@container (max-width: 20rem)';
const touchTarget = { '@media (pointer: coarse)': { minHeight: 44 } };

function itemIn(outline: CourseOutline, key: string): ItemView | undefined {
    return outline.sections.flatMap((section) => section.items).find((view) => view.key === key);
}

export function ChapterEditorPane({ courseRef, ...props }: ChapterEditorProps) {
    const t = useTranslations('study.manage');
    const opening = useCourseSession(courseRef, { manual: true });
    if (opening.status !== 'ready') {
        return (
            <Stack sx={{ p: 2, alignItems: 'flex-start', gap: 1 }}>
                {opening.status === 'failed' ? (
                    <Typography>{t(`openFailed.${opening.error}`)}</Typography>
                ) : (
                    <LoadingPage sx={{ alignSelf: 'center' }} />
                )}
                <Button onClick={() => props.onClose()}>{t('cancel')}</Button>
            </Stack>
        );
    }
    return <OpenChapter {...props} editor={opening.editor} />;
}

function OpenChapter({
    editor,
    itemKey,
    lessonPreview,
    sectionTarget,
    onCloseSection,
    onClose,
    onDirtyChange,
    ref,
}: Omit<ChapterEditorProps, 'courseRef'> & { editor: CourseEditor }) {
    const t = useTranslations('study.manage');
    const { user } = useAuth();
    const state = useEditorState(editor);
    const [opened] = useState(state.outline);
    const item = itemIn(state.outline, itemKey);
    const draft = useManualDraft({
        editor,
        state,
        username: user?.username,
        title: item?.title ?? '',
    });
    const { dirty, leave, recovery, save, saving } = draft;
    useLayoutEffect(() => {
        onDirtyChange?.(dirty);
        return () => onDirtyChange?.(false);
    }, [dirty, onDirtyChange]);
    useImperativeHandle(ref, () => ({ flush: leave }));

    const finish = async () => {
        if (await save()) onClose(itemIn(editor.getState().outline, itemKey));
    };
    const cancel = async () => {
        if (!(await leave())) return;
        // An earlier save or a merge can have changed the chapter since the editor opened.
        const latest = itemIn(editor.getState().outline, itemKey);
        const unchanged = JSON.stringify(latest) === JSON.stringify(itemIn(opened, itemKey));
        onClose(unchanged ? undefined : latest);
    };

    if (recovery) return <RecoveredDraft recovery={recovery} onClose={() => onClose()} />;
    return (
        <DraftCounter.Provider value={draft.countField}>
            {item ? (
                <EditBoard
                    key={`${item.key}/${state.epoch}`}
                    editor={editor}
                    state={state}
                    item={item}
                    lessonPreview={lessonPreview}
                    sectionTarget={sectionTarget}
                    onCloseSection={onCloseSection}
                    finish={finish}
                    cancel={cancel}
                    closing={saving}
                />
            ) : (
                <Stack sx={{ p: 2, gap: 1, alignItems: 'flex-start' }}>
                    <Typography>{t('errors.missing')}</Typography>
                    <CourseNotice
                        editor={editor}
                        state={state}
                        onDismissRefusal={() => undefined}
                    />
                    <Button onClick={cancel} disabled={saving}>
                        {t('cancel')}
                    </Button>
                </Stack>
            )}
            {draft.dialog}
        </DraftCounter.Provider>
    );
}

function EditBoard({
    editor,
    state,
    item,
    lessonPreview,
    sectionTarget,
    onCloseSection,
    finish,
    cancel,
    closing,
}: Pick<ChapterEditorProps, 'lessonPreview' | 'sectionTarget' | 'onCloseSection'> & {
    finish: () => Promise<void>;
    cancel: () => Promise<void>;
    closing: boolean;
    editor: CourseEditor;
    state: EditorState;
    item: ItemView;
}) {
    const t = useTranslations('study.edit');
    const tm = useTranslations('study.manage');
    const tNav = useTranslations('navbar');
    // Reloading item.pgn after each edit would clear the selection and disconnect the field.
    const [pgn] = useState(item.pgn);
    const [board, setBoard] = useState<{ chess: Chess; binding: BoundBoard }>();
    const [engineOn, setEngineOn] = useState(false);
    const engine = useMemo(() => ({ enabled: engineOn, setEnabled: setEngineOn }), [engineOn]);
    const [refusal, setRefusal] = useState<EditError>();
    const section = state.outline.sections.find((s) => s.items.some((i) => i.id === item.id));
    // Only an explicit opening mode overrides the lesson preview. Available modes do not.
    const inherited = inheritedMode(item.pgn, section, state.outline.settings, !!lessonPreview);
    const openingMode = item.settings.mode === 'inherit' ? inherited.mode : item.settings.mode;
    const lesson = openingMode === 'lesson';
    const plan = useMemo<ItemPlan>(
        () => ({ mode: openingMode, side: item.plan.side }),
        [openingMode, item.plan.side],
    );
    const [view, setView] = useState<'steps' | 'moves'>('steps');
    const inSteps = lesson && view === 'steps';
    const [studentPgn, setStudentPgn] = useState<string>();
    const previewing = studentPgn !== undefined;
    const previewButton = useRef<HTMLButtonElement>(null);
    const wasPreviewing = useRef(false);
    useEffect(() => {
        if (wasPreviewing.current && !previewing) {
            previewButton.current?.focus({ preventScroll: true });
        }
        wasPreviewing.current = previewing;
    }, [previewing]);
    const [title, setTitle] = useState<string>();
    useDirtyDraft(title !== undefined);
    // The board is inert during a save, which drops the focus. Return it if the save fails.
    const saveButton = useRef<HTMLButtonElement>(null);
    const wasClosing = useRef(false);
    useEffect(() => {
        if (wasClosing.current && !closing && document.activeElement === document.body) {
            saveButton.current?.focus({ preventScroll: true });
        }
        wasClosing.current = closing;
    }, [closing]);
    const root = useRef<HTMLDivElement>(null);
    const epoch = state.epoch;
    const current = useCallback(() => editor.getState().epoch === epoch, [editor, epoch]);
    const ready = !!board && !closing;
    const initialize = (_board: unknown, chess: Chess) => {
        if (root.current && current())
            setBoard({ chess, binding: editor.bindBoard(item.id, chess) });
    };
    useLayoutEffect(() => {
        if (!board) return;
        const unsubscribe = editor.subscribe(() => {
            if (root.current && !current()) root.current.inert = true;
        });
        return () => {
            unsubscribe();
            board.binding.release();
        };
    }, [editor, current, board]);

    const apply = (op: EditOp) => {
        if (!ready || !current()) return false;
        const result = editor.apply(op);
        setRefusal(result.ok ? undefined : result.error);
        return result.ok;
    };
    const block =
        state.save.status === 'blocked' && state.save.reason.kind === 'unreadableItem'
            ? state.save.reason
            : undefined;
    const boardLabel = block
        ? t(block.item === item.id ? 'boardUnreadable' : 'boardStranded')
        : board
          ? undefined
          : t('boardLoading');
    const notice = (
        <CourseNotice
            editor={editor}
            state={state}
            refusal={refusal}
            onDismissRefusal={() => setRefusal(undefined)}
        />
    );
    const settings = (
        <Stack
            className={BlockBoardKeyboardShortcuts}
            // Let the fields shrink more than the moves on short screens.
            sx={{
                px: 1.5,
                py: 1,
                gap: 1,
                overflowY: 'auto',
                flexShrink: 2,
                '& > *': { flexShrink: 0 },
            }}
        >
            <Stack>
                <CommitField
                    variant='standard'
                    fullWidth
                    value={item.title}
                    fieldDraft={{ text: title, change: setTitle }}
                    disabled={!ready}
                    slotProps={{
                        input: { sx: { typography: 'subtitle1', fontWeight: 500 } },
                        htmlInput: {
                            'aria-label': t('chapterName'),
                            className: BlockBoardKeyboardShortcuts,
                            sx: { py: 0, pb: 0.25 },
                        },
                    }}
                    onCommit={(next) => apply({ type: 'renameItem', item: item.id, title: next })}
                />
                {!lesson && (
                    <Typography variant='body2' color='text.secondary' noWrap>
                        {section && section.name !== item.title
                            ? section.name
                            : state.outline.settings.name}
                    </Typography>
                )}
            </Stack>
            <Stack direction='row' sx={{ flexWrap: 'wrap', gap: 1 }}>
                <ModeSelect
                    look='compact'
                    label={t('opensIn')}
                    help={
                        <HelpButton topic={t('opensIn')}>
                            <OpensInHelp openingMode={plan.mode} from={inherited.from} />
                        </HelpButton>
                    }
                    disabled={!ready}
                    value={item.settings.mode}
                    inherited={inherited}
                    onChange={(mode) =>
                        apply({ type: 'setItemSettings', items: [item.id], settings: { mode } })
                    }
                    sx={{ flex: '1 1 8rem' }}
                />
                <SideSelect
                    look='compact'
                    disabled={!ready}
                    value={item.settings.side}
                    onChange={(side) =>
                        apply({ type: 'setItemSettings', items: [item.id], settings: { side } })
                    }
                    sx={{ flex: '1 1 6.25rem' }}
                />
            </Stack>
            <ItemOfferedModesSelect
                item={item}
                openingMode={plan.mode}
                sectionModes={section?.offeredModes}
                courseModes={state.outline.settings.offeredModes}
                apply={apply}
                disabled={!ready}
                compact={{
                    label: t('availableModes'),
                    help: (
                        <HelpButton topic={t('availableModes')}>
                            <AvailableModesHelp
                                openingMode={plan.mode}
                                from={section?.offeredModes ? 'section' : 'course'}
                            />
                        </HelpButton>
                    ),
                }}
            />
        </Stack>
    );
    const lessonBar = lesson && (
        <Stack
            direction='row'
            className={BlockBoardKeyboardShortcuts}
            sx={{
                position: 'sticky',
                top: 0,
                zIndex: 2,
                flexShrink: 0,
                flexWrap: 'wrap',
                alignItems: 'center',
                px: 0.5,
                bgcolor: 'background.paper',
                backgroundImage: 'var(--Paper-overlay)',
                borderTop: 1,
                borderBottom: 1,
                borderColor: 'divider',
            }}
        >
            <ToggleButtonGroup
                exclusive
                size='small'
                color='primary'
                aria-label={t('steps.view')}
                value={view}
                onChange={(_, next: typeof view | null) => next && setView(next)}
                sx={{
                    '& .MuiToggleButton-root': {
                        minHeight: 36,
                        px: 1,
                        py: 0,
                        border: 0,
                        borderRadius: 0,
                        borderBottom: '2px solid transparent',
                        fontSize: '0.75rem',
                        '@media (pointer: coarse)': { minHeight: 44 },
                    },
                    '& .MuiToggleButton-root.Mui-selected': {
                        borderBottomColor: 'primary.main',
                        bgcolor: 'transparent',
                        '&:hover': { bgcolor: 'action.hover' },
                    },
                }}
            >
                <ToggleButton value='steps'>{t('steps.steps')}</ToggleButton>
                <ToggleButton value='moves'>{t('steps.moves')}</ToggleButton>
            </ToggleButtonGroup>
            {inSteps && board && <PositionNavigation chess={board.chess} side={plan.side} />}
        </Stack>
    );
    const panel = (
        <Stack data-testid='study-panel' sx={{ flexGrow: 1, minHeight: 0 }}>
            {sectionTarget && (
                <SectionSettingsPane
                    key={sectionTarget.id}
                    target={sectionTarget}
                    outline={state.outline}
                    apply={apply}
                    disabled={!ready || previewing}
                    onClose={() => onCloseSection?.()}
                />
            )}
            {/* Keep the item editor mounted so closing section settings restores its position. */}
            <Box
                sx={
                    sectionTarget
                        ? { display: 'none' }
                        : inSteps
                          ? {
                                flex: '1 1 0',
                                minHeight: 0,
                                overflowY: 'auto',
                                // Focused fields stay clear of the sticky bar, which can wrap.
                                scrollPaddingTop: '5rem',
                            }
                          : { display: 'contents' }
                }
            >
                {settings}
                {lessonBar}
                {inSteps ? (
                    board && (
                        <>
                            {engineOn && <EngineSection />}
                            <LessonSteps chess={board.chess} binding={board.binding} plan={plan} />
                        </>
                    )
                ) : (
                    <Stack
                        sx={{
                            flex: '1 1 6rem',
                            minHeight: 0,
                            borderTop: lesson ? 0 : 1,
                            borderColor: 'divider',
                        }}
                    >
                        {board && (
                            <ChapterTextProvider
                                chess={board.chess}
                                binding={board.binding}
                                plan={plan}
                            >
                                <UnderboardPgnText />
                            </ChapterTextProvider>
                        )}
                    </Stack>
                )}
            </Box>
            <Stack
                data-testid='chapter-editor-footer'
                className={BlockBoardKeyboardShortcuts}
                sx={{
                    position: 'sticky',
                    bottom: 0,
                    zIndex: 2,
                    containerType: 'inline-size',
                    bgcolor: 'background.paper',
                    backgroundImage: 'var(--Paper-overlay)',
                    borderTop: 1,
                    borderColor: 'divider',
                    px: 1.5,
                    py: 1,
                    // Reserve 2rem for the buttons when the notice scrolls.
                    maxHeight: 'calc(45% + 2rem)',
                    flexShrink: 0,
                    gap: 0.5,
                }}
            >
                <Box sx={{ minHeight: 0, overflowY: 'auto', '&:empty': { display: 'none' } }}>
                    {notice}
                </Box>
                {boardLabel && (
                    <Typography variant='caption' color='text.secondary' sx={{ flexShrink: 0 }}>
                        {boardLabel}
                    </Typography>
                )}
                <Stack
                    direction='row'
                    sx={{
                        flexShrink: 0,
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: 1,
                        // The board's resize handle occupies the bottom-right corner.
                        pr: '1.5rem',
                    }}
                >
                    {lesson && !sectionTarget && (
                        <Button
                            ref={previewButton}
                            size='small'
                            variant='outlined'
                            startIcon={<Visibility />}
                            aria-label={t('steps.previewAsStudent')}
                            title={t('steps.previewAsStudent')}
                            disabled={!ready}
                            onClick={() => {
                                setEngineOn(false);
                                setStudentPgn(board?.chess.renderPgn());
                            }}
                            sx={{
                                ...touchTarget,
                                flexShrink: 0,
                                [NARROW_FOOTER]: {
                                    minWidth: 0,
                                    px: 1,
                                    '& .MuiButton-startIcon': { mx: 0 },
                                },
                            }}
                        >
                            <Box component='span' sx={{ [NARROW_FOOTER]: { display: 'none' } }}>
                                {t('steps.preview')}
                            </Box>
                        </Button>
                    )}
                    <Stack direction='row' sx={{ ml: 'auto', gap: 1 }}>
                        <Button size='small' disabled={!ready} onClick={cancel} sx={touchTarget}>
                            {tm('cancel')}
                        </Button>
                        <Button
                            ref={saveButton}
                            variant='contained'
                            size='small'
                            disabled={!ready}
                            onClick={finish}
                            sx={touchTarget}
                        >
                            {closing ? tm('save.saving') : t('draft.save')}
                        </Button>
                    </Stack>
                </Stack>
            </Stack>
        </Stack>
    );

    return (
        <PgnErrorBoundary
            pgn={pgn}
            fallbackActions={
                <Stack sx={{ alignItems: 'flex-start', gap: 1 }}>
                    {notice}
                    <Button onClick={cancel} disabled={closing}>
                        {tm('cancel')}
                    </Button>
                </Stack>
            }
        >
            {/* The board measures the first layout in the document, so the preview comes first. */}
            {previewing && (
                <StudentPreview
                    pgn={studentPgn}
                    side={plan.side}
                    onClose={() => setStudentPgn(undefined)}
                />
            )}
            {/* Keep the board mounted to preserve the position and unsaved edits. */}
            <div ref={root} inert={!ready || previewing} hidden={previewing}>
                <GameContext.Provider value={AUTHOR_GAME}>
                    <EngineControlContext.Provider value={engine}>
                        <PgnBoard
                            pgn={pgn}
                            onInitialize={initialize}
                            startOrientation={item.plan.side}
                            showPlayerHeaders={false}
                            underboardTabs={[]}
                            rightTabs={[
                                {
                                    name: 'reader',
                                    tooltip: tNav('reader'),
                                    icon: <MenuBook />,
                                    element: panel,
                                },
                            ]}
                            initialRightTab='reader'
                            allowMoveDeletion
                            allowDeleteBefore
                            slots={BOARD_SLOTS}
                        />
                    </EngineControlContext.Provider>
                </GameContext.Provider>
            </div>
        </PgnErrorBoundary>
    );
}
