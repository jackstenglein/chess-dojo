import type { Move } from '@jackstenglein/chess';
import {
    AltRoute,
    CheckCircle,
    ChevronLeft,
    ChevronRight,
    EmojiEvents,
    FirstPage,
    Lightbulb,
    Replay,
    School,
    Visibility,
} from '@mui/icons-material';
import {
    Alert,
    type AlertColor,
    AlertTitle,
    Box,
    Button,
    type ButtonProps,
    IconButton,
    Stack,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { ReactNode, useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { moveLabel } from './bookview/shared';
import { LessonEvent, LessonState, LessonStep, readPreface, studentStep } from './courseEditor';
import { readerTextSx } from './ReaderTextSettings';

/** A position the student has passed. A null move is the first position of the game. */
export interface LessonPage {
    move: Move | null;
    text: string;
}

/** `current` ends the review where the lesson stopped. */
export type LessonReviewTarget = 'first' | 'previous' | 'next' | 'current';

export interface LessonControls {
    state: LessonState;
    send: (event: LessonEvent) => void;
    /** The page under review. The lesson waits in `state` until the review ends. */
    page?: LessonPage;
    hasPrevious: boolean;
    /** Has no effect on answers, progress or the current question. */
    review: (target: LessonReviewTarget) => void;
}

/** Space continues the lesson when this board has focus. */
export const LESSON_BOARD_ID = 'study-lesson-board';

const DIALOGS =
    'dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], [data-testid="promotion-dialog"]';

/** Elements that use the arrow, Home or End keys themselves. */
const USES_ARROWS = [
    'input',
    'textarea',
    'select',
    'audio',
    'video',
    '[contenteditable]:not([contenteditable="false"])',
    ...[
        'combobox',
        'grid',
        'listbox',
        'menu',
        'menubar',
        'radiogroup',
        'separator',
        'slider',
        'spinbutton',
        'tablist',
        'textbox',
        'tree',
    ].map((role) => `[role="${role}"]`),
].join();

const REVIEW_KEYS: Partial<Record<string, LessonReviewTarget>> = {
    ArrowLeft: 'previous',
    ArrowRight: 'next',
    Home: 'first',
    End: 'current',
};

function isBehindDialog(element: HTMLElement) {
    // MUI modals, including menus, mark the rest of the page as aria-hidden.
    if (element.closest('[aria-hidden="true"], [inert]')) return true;
    return Array.from(document.querySelectorAll(DIALOGS)).some(
        (dialog) =>
            !dialog.contains(element) &&
            // Closed keepMounted dialogs stay in the DOM but are not visible.
            (dialog.checkVisibility?.({ checkVisibilityCSS: true }) ?? true),
    );
}

type CalloutKind =
    'correct' | 'alternative' | 'wrong' | 'complete' | 'guided' | 'hint' | 'solution';

interface CalloutProps {
    kind: CalloutKind;
    title: string;
    text: string;
    /** The player's own words below the author's text. */
    note?: string;
}

interface CalloutStyle {
    severity: AlertColor;
    icon?: ReactNode;
    light: string;
    dark: string;
}

const CALLOUTS: Record<CalloutKind, CalloutStyle> = {
    correct: { severity: 'success', light: 'success.dark', dark: 'success.light' },
    alternative: {
        severity: 'success',
        icon: <AltRoute fontSize='inherit' />,
        light: 'success.dark',
        dark: 'success.light',
    },
    wrong: { severity: 'error', light: 'error.dark', dark: 'error.light' },
    complete: {
        severity: 'info',
        icon: <EmojiEvents fontSize='inherit' />,
        light: 'info.dark',
        dark: 'info.light',
    },
    guided: {
        severity: 'info',
        icon: <School fontSize='inherit' />,
        light: 'primary.dark',
        dark: 'primary.main',
    },
    hint: {
        severity: 'warning',
        icon: <Lightbulb fontSize='inherit' />,
        light: 'color-mix(in srgb, var(--mui-palette-banana-main) 55%, black)',
        dark: 'banana.main',
    },
    solution: {
        severity: 'info',
        icon: <Visibility fontSize='inherit' />,
        light: 'primary.dark',
        dark: 'primary.main',
    },
};

const ACTION_HEIGHT = 44;

/** Ignore quick repeat clicks and key presses so they don't skip the next page. */
const PAGE_MIN_MS = 400;

const actionSx = { color: 'text.secondary' };
const stepSx = { ...actionSx, width: ACTION_HEIGHT, height: ACTION_HEIGHT };

/** In a narrower panel, labels on every completion action would take up to three rows. */
const NARROW_ACTIONS = '@container lesson-actions (max-width: 30rem)';

/** An action that shows its label, or its icon where the panel is too narrow for the label. */
function SecondaryAction({
    label,
    icon,
    sx,
    narrowSx,
    ...props
}: Omit<ButtonProps, 'children' | 'sx'> & {
    label: string;
    icon: ReactNode;
    sx?: object;
    narrowSx?: object;
}) {
    return (
        <Button
            aria-label={label}
            title={label}
            {...props}
            sx={{
                flexShrink: 0,
                '& svg': { display: 'none' },
                [NARROW_ACTIONS]: {
                    minWidth: ACTION_HEIGHT,
                    px: 0,
                    '& svg': { display: 'block' },
                    '& span[data-label]': { display: 'none' },
                    ...narrowSx,
                },
                ...sx,
            }}
        >
            {icon}
            <span data-label>{label}</span>
        </Button>
    );
}

const keycapSx = {
    display: 'none',
    '@media (hover: hover) and (pointer: fine)': { display: 'inline-block' },
    ml: 1,
    px: 0.75,
    border: '1px solid color-mix(in srgb, currentcolor 45%, transparent)',
    borderRadius: '4px',
    fontFamily: 'inherit',
    fontSize: '0.75rem',
    fontWeight: 'fontWeightRegular',
    lineHeight: 1.5,
    textTransform: 'none',
} as const;

// MUI Alert defaults to role=alert. The containing live region already announces the feedback.
function Callout({ kind, title, text, note }: CalloutProps) {
    const { severity, icon, light, dark } = CALLOUTS[kind];
    return (
        <Alert
            severity={severity}
            variant='outlined'
            icon={icon}
            role='note'
            data-testid={`study-lesson-${kind}`}
            sx={[
                {
                    flexShrink: 0,
                    borderColor: 'color-mix(in srgb, currentcolor 67%, transparent)',
                    fontSize: 'var(--reader-text-size)',
                    '& .MuiAlert-icon': { color: 'inherit', fontSize: '1.25em' },
                },
                (theme) => ({ color: light, ...theme.applyStyles('dark', { color: dark }) }),
                (kind === 'hint' || kind === 'solution') && { mt: 'auto' },
            ]}
        >
            <AlertTitle sx={text || note ? undefined : { mb: 0 }}>{title}</AlertTitle>
            {text && <Typography sx={{ color: 'text.primary' }}>{text}</Typography>}
            {note && (
                <Typography sx={{ color: 'text.primary', mt: text ? 1 : 0 }}>{note}</Typography>
            )}
        </Alert>
    );
}

export function LessonCard({
    state,
    send,
    page,
    hasPrevious,
    review,
    alwaysShowHints,
    onRead,
    onNext,
}: LessonControls & {
    alwaysShowHints: boolean;
    onRead?: () => void;
    onNext?: () => void;
}) {
    const t = useTranslations('study');
    const tBoard = useTranslations('analysisBoard.boardButtons');
    const tSettings = useTranslations('analysisBoard.underboard.settings');
    const scroll = useRef<HTMLDivElement>(null);
    const continueButton = useRef<HTMLButtonElement>(null);
    const lastClickPhase = useRef<LessonState['phase'] | 'review' | null>(null);
    const shownAt = useRef(0);
    const { leadIn, start } = state.lesson;
    // The move that led to the position on the board, unless a callout names it.
    const reached = page
        ? page.move
        : state.phase === 'leadIn'
          ? leadIn?.steps[state.played - 1]?.expected
          : state.phase === 'waiting' && !state.answered
            ? state.after
            : undefined;
    // Text-only chapters have no moves to complete, review or replay.
    const hasMoves = leadIn !== undefined || state.lesson.after(null) !== undefined;
    const played = state.phase === 'complete' && hasMoves;
    // After completion the student turns every page freely, past the questions too.
    const isFreeReview = page !== undefined && state.phase === 'complete';
    // The preface does not give away the first move.
    const reviewedStep =
        isFreeReview && (page.move || !page.text)
            ? studentStep(state.lesson, page.move)
            : undefined;
    const text = page
        ? page.text || (reviewedStep && !reviewedStep.guided ? t('lesson.prompt') : '')
        : state.phase === 'wrong'
          ? state.feedback
          : state.phase === 'takingBack'
            ? ''
            : state.text || (state.phase === 'turn' ? t('lesson.prompt') : '');
    const hintShown =
        !page &&
        state.phase === 'turn' &&
        (state.hint === 'shown' || (state.hint === 'auto' && alwaysShowHints));
    // Scroll to hints only when the student asks for help.
    const helpRequested =
        !page && state.phase === 'turn' && (state.moveShown || state.hint === 'shown');
    const guidedHelp = ({ expected }: LessonStep): CalloutProps => ({
        kind: 'guided',
        title: t('lesson.play', { move: moveLabel(expected) }),
        text: '',
    });
    let help: CalloutProps | undefined;
    if (page) {
        if (reviewedStep?.guided) {
            help = guidedHelp(reviewedStep);
        } else if (reviewedStep?.texts.hint && alwaysShowHints) {
            help = { kind: 'hint', title: t('lesson.hint'), text: reviewedStep.texts.hint };
        }
    } else if (state.phase === 'turn') {
        const { expected, texts } = state.step;
        if (state.moveShown) {
            // The move's comment belongs to the position after it.
            help = { kind: 'solution', title: moveLabel(expected), text: '' };
        } else if (hintShown) {
            help = { kind: 'hint', title: t('lesson.hint'), text: texts.hint };
        }
    } else if (state.phase === 'guided') {
        help = guidedHelp(state.step);
    }
    const result: Omit<CalloutProps, 'text'> | undefined = page
        ? undefined
        : state.phase === 'wrong' || state.phase === 'takingBack'
          ? { kind: 'wrong', title: t('solve.wrong') }
          : state.phase === 'waiting' && state.after && state.answered
            ? state.resume
                ? {
                      kind: 'alternative',
                      title: t('lesson.accepted', { move: moveLabel(state.after) }),
                      note: t('lesson.resume', { move: moveLabel(state.resume.expected) }),
                  }
                : { kind: 'correct', title: t('solve.correct') }
            : played
              ? { kind: 'complete', title: t('lesson.complete') }
              : undefined;
    // Identifies the page on screen. Hints and revealed moves belong to the same page.
    const pageKey = page
        ? `review ${page.move?.ply ?? 0}`
        : `${state.phase} ${'step' in state ? state.step.expected.ply : (reached?.ply ?? 0)}`;
    useLayoutEffect(() => {
        shownAt.current = performance.now();
    }, [pageKey]);
    useLayoutEffect(() => {
        const container = scroll.current;
        if (!container) return;
        container.scrollTop = 0;
        const last = container.lastElementChild;
        if (!helpRequested || !(last instanceof HTMLElement)) return;
        const showHelp = () => {
            container.scrollTop = last.offsetTop;
        };
        showHelp();
        const observer = new ResizeObserver(showHelp);
        observer.observe(container);
        // A font size change can move the hint without resizing its container.
        observer.observe(last);
        return () => observer.disconnect();
    }, [pageKey, text, help?.kind, helpRequested]);

    const canStart = !page && state.phase === 'intro' && !!readPreface(state.lesson);
    const canContinue =
        canStart ||
        (!page &&
            (state.phase === 'leadIn' ||
                state.phase === 'guided' ||
                (state.phase === 'waiting' && state.timer === null)));
    const goOn = () => {
        // The student has seen the board after their own answer, so Continue can work at once.
        const isNewPage =
            state.phase === 'intro' ||
            state.phase === 'guided' ||
            (state.phase === 'leadIn' && !!state.text) ||
            (state.phase === 'waiting' && !state.answered);
        if (isNewPage && performance.now() - shownAt.current < PAGE_MIN_MS) return;
        send({ type: state.phase === 'intro' ? 'start' : 'next' });
    };

    const onReviewKey = useEffectEvent((event: KeyboardEvent, target: LessonReviewTarget) => {
        event.preventDefault();
        if (target !== 'next' || page) {
            review(target);
        } else if (canContinue && !event.repeat) {
            // A held key stops where the lesson is waiting.
            goOn();
        }
    });

    useEffect(() => {
        // Ignore repeats of the Space press that triggered Continue.
        let handledPress = false;
        const onKeyDown = (event: KeyboardEvent) => {
            const reviewTarget = REVIEW_KEYS[event.key];
            if (event.key !== ' ' && !reviewTarget) return;
            if (!reviewTarget && !event.repeat) handledPress = false;
            if (
                !scroll.current ||
                event.defaultPrevented ||
                event.isComposing ||
                event.ctrlKey ||
                event.metaKey ||
                event.altKey ||
                event.shiftKey ||
                isBehindDialog(scroll.current)
            ) {
                return;
            }
            if (reviewTarget) {
                const { target } = event;
                if (target instanceof Element && target.closest(USES_ARROWS)) return;
                onReviewKey(event, reviewTarget);
                return;
            }
            if (
                // Any other focused element keeps its own Space behavior.
                event.target !== document.body &&
                event.target !== scroll.current &&
                event.target !== document.getElementById(LESSON_BOARD_ID)
            ) {
                return;
            }
            if (event.repeat) {
                // Holding Space must not scroll the page after Continue disappears.
                if (handledPress) event.preventDefault();
                return;
            }

            const button = continueButton.current;
            if (!button || button.disabled) return;
            event.preventDefault();
            handledPress = true;
            button.click();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    return (
        <Stack
            data-testid='study-lesson-card'
            data-status={page ? 'review' : state.phase}
            onClick={() => {
                lastClickPhase.current = page ? 'review' : state.phase;
            }}
            sx={{ minHeight: 0, flexGrow: 1, ...readerTextSx }}
        >
            <Stack
                ref={scroll}
                aria-live='polite'
                sx={{
                    position: 'relative',
                    flexGrow: 1,
                    minHeight: 0,
                    overflowY: 'auto',
                    mx: 2,
                    my: 1.5,
                    gap: 2,
                    overflowWrap: 'anywhere',
                    whiteSpace: 'pre-line',
                }}
            >
                {(reached || (page && !text)) && (
                    <Typography sx={{ fontWeight: 'fontWeightBold' }}>
                        {reached ? moveLabel(reached) : t('edit.steps.startingPosition')}
                    </Typography>
                )}
                {result ? (
                    <Callout {...result} text={text} />
                ) : (
                    text && <Typography>{text}</Typography>
                )}
                {help && <Callout {...help} />}
                {!page && leadIn && start && (state.phase === 'leadIn' || canStart) && (
                    <Typography color='text.secondary'>
                        {t('lesson.startsAfter', { move: moveLabel(start) })}
                    </Typography>
                )}
            </Stack>
            <Stack
                direction='row'
                sx={{
                    flexShrink: 0,
                    alignItems: 'center',
                    gap: 0.5,
                    px: 1,
                    py: 0.5,
                    minHeight: (theme) => `calc(${ACTION_HEIGHT}px + ${theme.spacing(1)} + 1px)`,
                    borderTop: 1,
                    borderColor: 'divider',
                    containerType: 'inline-size',
                    containerName: 'lesson-actions',
                    '& .MuiButton-root': { minHeight: ACTION_HEIGHT },
                }}
            >
                <Stack
                    direction='row'
                    data-testid='study-lesson-actions'
                    sx={{
                        flexGrow: 1,
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: 0.5,
                        [NARROW_ACTIONS]:
                            state.phase === 'complete' ? { flexWrap: 'nowrap' } : undefined,
                    }}
                >
                    {/* Separate buttons prevent focus from jumping to Show the move. */}
                    {!page && state.phase === 'turn' && (
                        <>
                            <Button
                                color='inherit'
                                aria-expanded={state.moveShown}
                                onClick={(event) => {
                                    const doubleClickBeganBeforeTurn =
                                        event.detail > 1 && lastClickPhase.current !== 'turn';
                                    if (!doubleClickBeganBeforeTurn) send({ type: 'showMove' });
                                }}
                                sx={actionSx}
                            >
                                {state.moveShown ? t('lesson.hideMove') : t('lesson.showMove')}
                            </Button>
                            {state.hint !== 'none' && (
                                <Button
                                    color='inherit'
                                    aria-expanded={hintShown}
                                    onClick={() =>
                                        send({
                                            type: 'hint',
                                            choice: hintShown ? 'hidden' : 'shown',
                                        })
                                    }
                                    sx={{ ...actionSx, ml: 'auto' }}
                                >
                                    {hintShown ? t('lesson.hideHint') : t('lesson.hint')}
                                </Button>
                            )}
                        </>
                    )}
                    {!page && state.phase === 'wrong' && (
                        <Button
                            color='inherit'
                            onClick={() => send({ type: 'retry' })}
                            sx={actionSx}
                        >
                            {t('lesson.retry')}
                        </Button>
                    )}
                    {isFreeReview && (
                        <>
                            <Stack
                                direction='row'
                                data-testid='study-lesson-completed'
                                sx={{ typography: 'body2', alignItems: 'center', gap: 0.5, px: 1 }}
                            >
                                <CheckCircle color='success' fontSize='small' />
                                {t('session.completed')}
                            </Stack>
                            <SecondaryAction
                                label={t('lesson.replay')}
                                icon={<Replay />}
                                color='inherit'
                                onClick={(event) => {
                                    const doubleClickBeganBeforeReview =
                                        event.detail > 1 && lastClickPhase.current !== 'review';
                                    if (!doubleClickBeganBeforeReview) send({ type: 'reset' });
                                }}
                                sx={actionSx}
                            />
                        </>
                    )}
                    {((page && !isFreeReview) || canContinue) && (
                        <Button
                            ref={continueButton}
                            variant={canStart ? 'contained' : 'text'}
                            color={canStart ? 'primary' : 'inherit'}
                            aria-keyshortcuts='Space'
                            onClick={page ? () => review('current') : goOn}
                            sx={canStart ? undefined : actionSx}
                        >
                            {page
                                ? t('lesson.back')
                                : canStart
                                  ? t('lesson.start')
                                  : t('overview.continue')}
                            <Box component='kbd' aria-hidden='true' sx={keycapSx}>
                                {tSettings('keySpace')}
                            </Box>
                        </Button>
                    )}
                    {!page && state.phase === 'complete' && (
                        <>
                            {onNext && (
                                <Button
                                    variant='contained'
                                    onClick={onNext}
                                    // The smallest phones break the label over two lines.
                                    sx={{ [NARROW_ACTIONS]: { py: 0.5, lineHeight: 1.35 } }}
                                >
                                    {t('lesson.next')}
                                </Button>
                            )}
                            {played && (
                                <>
                                    <SecondaryAction
                                        label={t('lesson.review')}
                                        icon={<FirstPage />}
                                        onClick={() => review('first')}
                                        // Place the icon beside the arrows that step through moves.
                                        narrowSx={{ order: 1, ml: 'auto' }}
                                    />
                                    <SecondaryAction
                                        label={t('lesson.replay')}
                                        icon={<Replay />}
                                        onClick={() => send({ type: 'reset' })}
                                    />
                                </>
                            )}
                            {!played && onRead && (
                                <Button onClick={onRead}>{t('lesson.read')}</Button>
                            )}
                        </>
                    )}
                </Stack>
                {hasMoves && (
                    <Stack direction='row' sx={{ flexShrink: 0, alignSelf: 'flex-end' }}>
                        <IconButton
                            aria-label={tBoard('previousMove')}
                            aria-keyshortcuts='ArrowLeft'
                            disabled={!hasPrevious}
                            onClick={() => review('previous')}
                            sx={stepSx}
                        >
                            <ChevronLeft />
                        </IconButton>
                        <IconButton
                            // With nothing else to continue, Space turns the page.
                            ref={isFreeReview ? continueButton : undefined}
                            aria-label={tBoard('nextMove')}
                            aria-keyshortcuts={isFreeReview ? 'ArrowRight Space' : 'ArrowRight'}
                            disabled={!page && !canContinue}
                            onClick={page ? () => review('next') : goOn}
                            sx={stepSx}
                        >
                            <ChevronRight />
                        </IconButton>
                    </Stack>
                )}
            </Stack>
        </Stack>
    );
}
