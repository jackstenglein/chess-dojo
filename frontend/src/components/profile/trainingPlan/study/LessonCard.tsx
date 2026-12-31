import { AltRoute, EmojiEvents, Lightbulb, Visibility } from '@mui/icons-material';
import { Alert, type AlertColor, AlertTitle, Box, Button, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { moveLabel } from './bookview/shared';
import { LessonEvent, LessonState } from './courseEditor';
import { readerTextSx } from './ReaderTextSettings';

export interface LessonControls {
    state: LessonState;
    send: (event: LessonEvent) => void;
}

/** Space continues the lesson when this board has focus. */
export const LESSON_BOARD_ID = 'study-lesson-board';

const DIALOGS = 'dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"]';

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

type CalloutKind = 'correct' | 'alternative' | 'wrong' | 'complete' | 'hint' | 'solution';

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

const actionSx = { color: 'text.secondary' };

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
            <AlertTitle>{title}</AlertTitle>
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
    alwaysShowHints,
    onRead,
    onNext,
}: LessonControls & {
    alwaysShowHints: boolean;
    onRead?: () => void;
    onNext?: () => void;
}) {
    const t = useTranslations('study');
    const tSettings = useTranslations('analysisBoard.underboard.settings');
    const scroll = useRef<HTMLDivElement>(null);
    const continueButton = useRef<HTMLButtonElement>(null);
    const lastClickPhase = useRef<LessonState['phase'] | null>(null);
    // Text-only chapters have no moves to complete or replay.
    const played = state.phase === 'complete' && state.lesson.after(null) !== undefined;
    const text =
        state.phase === 'wrong'
            ? state.feedback
            : state.phase === 'takingBack'
              ? ''
              : state.text || (state.phase === 'turn' ? t('lesson.prompt') : '');
    const hintShown =
        state.phase === 'turn' &&
        (state.hint === 'shown' || (state.hint === 'auto' && alwaysShowHints));
    // Scroll to hints only when the student asks for help.
    const helpRequested = state.phase === 'turn' && (state.moveShown || state.hint === 'shown');
    let help: CalloutProps | undefined;
    if (state.phase === 'turn') {
        const { expected, texts } = state.step;
        if (state.moveShown) {
            help = { kind: 'solution', title: moveLabel(expected), text: texts.comment };
        } else if (hintShown) {
            help = { kind: 'hint', title: t('lesson.hint'), text: texts.hint };
        }
    }
    const result: Omit<CalloutProps, 'text'> | undefined =
        state.phase === 'wrong' || state.phase === 'takingBack'
            ? { kind: 'wrong', title: t('solve.wrong') }
            : state.phase === 'waiting' && state.after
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
    }, [state.phase, text, help?.kind, helpRequested]);

    useEffect(() => {
        // Ignore repeats of the Space press that triggered Continue.
        let handledPress = false;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== ' ') return;
            if (!event.repeat) handledPress = false;
            if (
                !scroll.current ||
                event.defaultPrevented ||
                event.isComposing ||
                event.ctrlKey ||
                event.metaKey ||
                event.altKey ||
                event.shiftKey ||
                // Any other focused element keeps its own Space behavior.
                (event.target !== document.body &&
                    event.target !== scroll.current &&
                    event.target !== document.getElementById(LESSON_BOARD_ID)) ||
                isBehindDialog(scroll.current)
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
            data-status={state.phase}
            onClick={() => {
                lastClickPhase.current = state.phase;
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
                {result ? (
                    <Callout {...result} text={text} />
                ) : (
                    text && <Typography>{text}</Typography>
                )}
                {help && <Callout {...help} />}
            </Stack>
            <Stack
                direction='row'
                data-testid='study-lesson-actions'
                sx={{
                    flexShrink: 0,
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: 0.5,
                    px: 1,
                    py: 0.5,
                    minHeight: (theme) => `calc(${ACTION_HEIGHT}px + ${theme.spacing(1)} + 1px)`,
                    borderTop: 1,
                    borderColor: 'divider',
                    '& .MuiButton-root': { minHeight: ACTION_HEIGHT },
                }}
            >
                {/* Separate buttons prevent focus from jumping to Show the move. */}
                {state.phase === 'turn' && (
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
                                    send({ type: 'hint', choice: hintShown ? 'hidden' : 'shown' })
                                }
                                sx={{ ...actionSx, ml: 'auto' }}
                            >
                                {hintShown ? t('lesson.hideHint') : t('lesson.hint')}
                            </Button>
                        )}
                    </>
                )}
                {state.phase === 'wrong' && (
                    <Button color='inherit' onClick={() => send({ type: 'retry' })} sx={actionSx}>
                        {t('lesson.retry')}
                    </Button>
                )}
                {state.phase === 'waiting' && state.timer === null && (
                    <Button
                        ref={continueButton}
                        color='inherit'
                        aria-keyshortcuts='Space'
                        onClick={() => send({ type: 'next' })}
                        sx={actionSx}
                    >
                        {t('overview.continue')}
                        <Box component='kbd' aria-hidden='true' sx={keycapSx}>
                            {tSettings('keySpace')}
                        </Box>
                    </Button>
                )}
                {state.phase === 'complete' && (
                    <>
                        {onNext && (
                            <Button variant='contained' onClick={onNext}>
                                {t('lesson.next')}
                            </Button>
                        )}
                        {played && (
                            <Button onClick={() => send({ type: 'reset' })}>
                                {t('lesson.replay')}
                            </Button>
                        )}
                        {onRead && <Button onClick={onRead}>{t('lesson.read')}</Button>}
                    </>
                )}
            </Stack>
        </Stack>
    );
}
