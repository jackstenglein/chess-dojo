import { useReconcile } from '@/board/Board';
import { BlockBoardKeyboardShortcuts, useChess } from '@/board/pgn/PgnBoard';
import { Chess, EventType, Move } from '@jackstenglein/chess';
import {
    Add,
    ArrowBack,
    ArrowForward,
    Check,
    ChevronLeft,
    ChevronRight,
    MoreVert,
} from '@mui/icons-material';
import {
    Box,
    Breadcrumbs,
    Button,
    Checkbox,
    Chip,
    FormControlLabel,
    IconButton,
    Link,
    Stack,
    Theme,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { ReactNode, useCallback, useEffect, useId, useReducer, useRef, useState } from 'react';
import { moveLabel } from '../bookview/shared';
import {
    BoundBoard,
    ItemPlan,
    readIntro,
    readLesson,
    readMoveTexts,
    Side,
    StepKind,
} from '../courseEditor';
import { HelpButton } from './ChapterHelp';
import { TextEntry } from './ChapterText';
import { findQuestion, LessonQuestion, movePath } from './lessonQuestion';
import { GuidedArrowsSwitch, LessonStart, StepKindToggle, StepRangeDialog } from './StepKind';
import { VariationMenu } from './VariationMenu';

const REFRESH_EVENTS = [
    EventType.LegalMove,
    EventType.NewVariation,
    EventType.Initialized,
    EventType.DeleteMove,
    EventType.DeleteBeforeMove,
    EventType.PromoteVariation,
    EventType.UpdateComment,
    EventType.UpdateCommand,
    EventType.UpdateNags,
    EventType.UpdateHeader,
];

function useQuestion(chess: Chess, side: Side) {
    const reconcile = useReconcile();
    const [, refresh] = useReducer((tick: number) => tick + 1, 0);
    useEffect(() => {
        const observer = { types: REFRESH_EVENTS, handler: refresh };
        chess.addObserver(observer);
        return () => chess.removeObserver(observer);
    }, [chess]);

    const show = useCallback(
        (move: Move | null) => {
            if (chess.currentMove() === move) return;
            chess.seek(move);
            reconcile();
        },
        [chess, reconcile],
    );
    const current = chess.currentMove();
    return { current, question: findQuestion(chess, side, current), show };
}

export function LessonSteps({
    chess,
    binding,
    plan,
}: {
    chess: Chess;
    binding: BoundBoard;
    plan: ItemPlan;
}) {
    const t = useTranslations('study.edit');
    const { boardRef } = useChess();
    const { current, question, show } = useQuestion(chess, plan.side);
    const playFrom = (move: Move | null) => {
        show(move);
        // On mobile, the board may be offscreen.
        boardRef?.current?.scrollIntoView({ block: 'nearest' });
    };

    // Open the lesson's first student move on the first visit only.
    const opened = useRef(false);
    useEffect(() => {
        if (opened.current) return;
        opened.current = true;
        if (chess.currentMove()) return;
        const first = readLesson(chess, plan).after(null)?.expected ?? null;
        show(findQuestion(chess, plan.side, first)?.before ?? null);
    }, [chess, plan, show]);

    return (
        <Box data-testid='lesson-steps' className={BlockBoardKeyboardShortcuts}>
            {question ? (
                <StepFields
                    key={movePath(question.before)}
                    chess={chess}
                    binding={binding}
                    plan={plan}
                    question={question}
                    current={current}
                    show={show}
                    playFrom={playFrom}
                />
            ) : (
                <Stack sx={fieldsSx}>
                    <Note>{t('steps.addFirstMove')}</Note>
                    <IntroField chess={chess} binding={binding} />
                </Stack>
            )}
        </Box>
    );
}

const fieldsSx = { px: 1.5, py: 1, gap: 1 };

/** Navigate between questions or return to the parent variation. */
export function PositionNavigation({ chess, side }: { chess: Chess; side: Side }) {
    const t = useTranslations('study.edit.steps');
    const { question, show } = useQuestion(chess, side);
    if (!question) return null;
    const { expected, lines, steps } = question;
    const index = expected ? steps.indexOf(expected) : steps.length;
    const previous = index > 0 ? steps[index - 1] : undefined;
    const next = steps.at(index + 1);
    const line = lines.at(-1);
    return (
        <>
            <Stack direction='row' sx={{ ml: 'auto', alignItems: 'center' }}>
                <IconButton
                    aria-label={t('previous')}
                    title={t('previous')}
                    disabled={!previous}
                    onClick={() => previous && show(previous.previous)}
                    sx={arrowSx}
                >
                    <ChevronLeft fontSize='small' />
                </IconButton>
                <Typography
                    variant='body2'
                    aria-live='polite'
                    sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
                >
                    {expected
                        ? t('position', { step: index + 1, total: steps.length })
                        : t('newStep')}
                </Typography>
                <IconButton
                    aria-label={t('next')}
                    title={t('next')}
                    disabled={!next}
                    onClick={() => next && show(next.previous)}
                    sx={arrowSx}
                >
                    <ChevronRight fontSize='small' />
                </IconButton>
            </Stack>
            {line && (
                <Breadcrumbs aria-label={t('line')} sx={{ flexBasis: '100%', px: 1, pb: 0.75 }}>
                    {lines.map((child, i) => (
                        <Link
                            key={i}
                            component='button'
                            type='button'
                            variant='body2'
                            // Return to the question where the enclosing line continues.
                            onClick={() => show(child.color === side[0] ? child : child.previous)}
                            sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}
                        >
                            {i === 0 && <ArrowBack fontSize='inherit' />}
                            {i === 0 ? t('mainLine') : moveLabel(lines[i - 1])}
                        </Link>
                    ))}
                    <Typography variant='body2' aria-current='location'>
                        {moveLabel(line)}
                    </Typography>
                </Breadcrumbs>
            )}
        </>
    );
}

const arrowSx = {
    p: 0,
    width: 32,
    height: 32,
    '@media (pointer: coarse)': { width: 44, height: 44 },
};

function StepFields({
    chess,
    binding,
    plan,
    question,
    current,
    show,
    playFrom,
}: {
    chess: Chess;
    binding: BoundBoard;
    plan: ItemPlan;
    question: LessonQuestion;
    current: Move | null;
    show: (move: Move | null) => void;
    playFrom: (move: Move | null) => void;
}) {
    const t = useTranslations('study.edit');
    const questionId = useId();
    const hintId = useId();
    const afterId = useId();
    const { before, expected, steps } = question;
    const lesson = readLesson(chess, plan);
    // The lesson never plays a variation, so its moves have no kind.
    const step = expected ? lesson.step(expected) : undefined;
    const guided = step?.guided === true;
    const [choosingRange, setChoosingRange] = useState(false);
    const setKind = (moves: Move[], kind: StepKind) => {
        for (const move of moves) binding.setTexts(move, { step: kind });
    };
    const beforeLabel = guided ? t('stepKinds.before') : t('steps.question');
    return (
        <Stack sx={fieldsSx}>
            {!expected && <Note>{t('steps.addSolution')}</Note>}
            {before && before === chess.history()[0] && (
                <IntroField chess={chess} binding={binding} />
            )}
            {expected && step && (
                <Stack direction='row' sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.5 }}>
                    <StepKindToggle
                        guided={guided}
                        onChange={(kind) => setKind([expected], kind)}
                    />
                    {steps.length > 1 && (
                        <Button size='small' onClick={() => setChoosingRange(true)} sx={actionSx}>
                            {t('stepKinds.several')}
                        </Button>
                    )}
                    {choosingRange && (
                        <StepRangeDialog
                            lesson={lesson}
                            steps={steps}
                            current={expected}
                            onApply={(moves, kind) => {
                                setKind(moves, kind);
                                setChoosingRange(false);
                            }}
                            onClose={() => setChoosingRange(false)}
                        />
                    )}
                    <LessonStart
                        lesson={lesson}
                        position={before}
                        onChange={(start, skip) => binding.setStart(start, skip)}
                    />
                </Stack>
            )}
            <Stack sx={{ gap: 0.5 }}>
                <Stack
                    direction='row'
                    sx={{
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        columnGap: 1,
                        rowGap: 0.5,
                    }}
                >
                    <FieldLabel htmlFor={questionId}>{beforeLabel}</FieldLabel>
                    <Stack
                        direction='row'
                        sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.5, minWidth: 0 }}
                    >
                        <MoveChip
                            label={before ? moveLabel(before) : t('steps.startingPosition')}
                            name={
                                before ? t('steps.after', { move: moveLabel(before) }) : undefined
                            }
                            pressed={current === before}
                            onClick={() => show(before)}
                        />
                        {expected && (
                            <>
                                <ArrowForward color='action' sx={{ fontSize: 16 }} />
                                <MoveChip
                                    label={moveLabel(expected)}
                                    name={t('steps.solution', { move: moveLabel(expected) })}
                                    pressed={current === expected}
                                    onClick={() => show(expected)}
                                />
                            </>
                        )}
                    </Stack>
                </Stack>
                <TextEntry
                    id={questionId}
                    label={beforeLabel}
                    placeholder={guided ? t('steps.optional') : t('steps.questionPlaceholder')}
                    rows={2}
                    value={before ? readMoveTexts(before).comment : readIntro(chess)}
                    write={(text) =>
                        before
                            ? binding.setTexts(before, { comment: text })
                            : binding.setIntro(text)
                    }
                    onFocus={() => show(before)}
                />
            </Stack>
            {expected && (
                <>
                    {step && guided ? (
                        <Stack sx={{ gap: 0.5 }}>
                            <FieldLabel htmlFor={afterId}>
                                {t('stepKinds.after', { move: moveLabel(expected) })}
                            </FieldLabel>
                            <TextEntry
                                id={afterId}
                                label={t('stepKinds.after', { move: moveLabel(expected) })}
                                placeholder={t('steps.optional')}
                                rows={2}
                                value={step.texts.comment}
                                write={(comment) => binding.setTexts(expected, { comment })}
                                onFocus={() => show(expected)}
                            />
                            {(step.texts.hint || step.texts.wrong || step.answered.length > 0) && (
                                <Note>{t('stepKinds.kept')}</Note>
                            )}
                            <GuidedArrowsSwitch
                                checked={lesson.arrows}
                                onChange={(shown) => binding.setGuidedArrows(shown)}
                            />
                        </Stack>
                    ) : (
                        <>
                            <Stack direction='row' sx={{ alignItems: 'center', gap: 1 }}>
                                <FieldLabel htmlFor={hintId}>{t('steps.hintLabel')}</FieldLabel>
                                <TextEntry
                                    id={hintId}
                                    label={t('steps.hint', { move: moveLabel(expected) })}
                                    placeholder={t('steps.optional')}
                                    rows={1}
                                    value={readMoveTexts(expected).hint}
                                    write={(hint) => binding.setTexts(expected, { hint })}
                                    onFocus={() => show(before)}
                                />
                            </Stack>
                            <AnswerFeedback
                                chess={chess}
                                binding={binding}
                                before={before}
                                expected={expected}
                                alternatives={question.alternatives}
                                current={current}
                                show={show}
                                playFrom={playFrom}
                            />
                        </>
                    )}
                    {steps.at(-1) === expected &&
                        (current === expected && !expected.next ? (
                            <Note>{t('steps.addReply')}</Note>
                        ) : (
                            <Button
                                size='small'
                                startIcon={<Add />}
                                onClick={() => playFrom(expected.next ?? expected)}
                                sx={{ ...actionSx, alignSelf: 'flex-start' }}
                            >
                                {t('steps.addStep')}
                            </Button>
                        ))}
                </>
            )}
        </Stack>
    );
}

function IntroField({ chess, binding }: { chess: Chess; binding: BoundBoard }) {
    const t = useTranslations('study.edit');
    const id = useId();
    return (
        <Stack sx={{ gap: 0.5 }}>
            <FieldLabel htmlFor={id}>{t('intro')}</FieldLabel>
            <TextEntry
                id={id}
                label={t('intro')}
                rows={2}
                value={readIntro(chess)}
                write={(intro) => binding.setIntro(intro)}
            />
        </Stack>
    );
}

/** Write feedback to the PGN as the author types so switching moves preserves it. */
function AnswerFeedback({
    chess,
    binding,
    before,
    expected,
    alternatives,
    current,
    show,
    playFrom,
}: {
    chess: Chess;
    binding: BoundBoard;
    before: Move | null;
    expected: Move;
    alternatives: Move[];
    current: Move | null;
    show: (move: Move | null) => void;
    playFrom: (move: Move | null) => void;
}) {
    const t = useTranslations('study.edit.steps');
    const tHelp = useTranslations('study.edit.help');
    const labelId = useId();
    const fieldId = useId();
    const [picked, setPicked] = useState<Move | 'other'>();
    const [adding, setAdding] = useState(false);
    const answers = [expected, ...alternatives];
    const played = answers.find((move) => move === current);
    if (played && (picked !== played || adding)) {
        // Keep this answer selected when another field takes the board back to the question.
        setPicked(played);
        setAdding(false);
    }
    const answer =
        played ??
        answers.find((move) => move === picked) ??
        (picked === 'other' ? undefined : expected);
    const alternative = answer === expected ? undefined : answer;
    const waiting = adding && current === before;

    const [menu, setMenu] = useState<{ move: Move; anchor: HTMLElement }>();
    // Undo and other edits can replace or promote the move while its menu is open.
    if (menu && !alternatives.includes(menu.move)) setMenu(undefined);
    const openMenu = (move: Move, anchor: HTMLElement) => {
        // Focus the button explicitly in Safari so the menu can return focus on close.
        anchor.focus({ preventScroll: true });
        setMenu({ move, anchor });
    };
    const answersRef = useRef<HTMLDivElement>(null);
    const [deletions, countDeletion] = useReducer((count: number) => count + 1, 0);
    useEffect(() => {
        if (deletions === 0) return;
        answersRef.current
            ?.querySelector<HTMLElement>('[aria-pressed="true"]')
            ?.focus({ preventScroll: true });
    }, [deletions]);

    return (
        <Stack sx={{ gap: 0.75 }}>
            <Stack
                ref={answersRef}
                direction='row'
                role='group'
                aria-labelledby={labelId}
                sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.5 }}
            >
                <Typography id={labelId} variant='caption' color='text.secondary' sx={{ mr: 0.25 }}>
                    {t('feedback')}
                </Typography>
                {answers.map((move, i) => (
                    <Box
                        key={`${i}/${move.san}`}
                        sx={{ display: 'inline-flex', alignItems: 'center', minWidth: 0 }}
                    >
                        <MoveChip
                            label={moveLabel(move)}
                            title={move === expected ? t('mainMove') : undefined}
                            accepted={move !== expected && readMoveTexts(move).accepted === true}
                            pressed={move === answer}
                            onClick={() => show(move)}
                            onMenu={
                                move === expected ? undefined : (anchor) => openMenu(move, anchor)
                            }
                        />
                        {move === alternative && (
                            <IconButton
                                aria-label={t('variationActions', { move: moveLabel(move) })}
                                title={t('variationActions', { move: moveLabel(move) })}
                                aria-haspopup='menu'
                                aria-expanded={menu?.move === move}
                                onClick={(event) => openMenu(move, event.currentTarget)}
                                sx={{
                                    p: 0,
                                    width: 28,
                                    height: 28,
                                    flexShrink: 0,
                                    '@media (pointer: coarse)': { width: 44, height: 44 },
                                }}
                            >
                                <MoreVert sx={{ fontSize: 18 }} />
                            </IconButton>
                        )}
                    </Box>
                ))}
                <MoveChip
                    label={t('otherMoves')}
                    pressed={!answer}
                    onClick={() => {
                        setPicked('other');
                        show(before);
                    }}
                />
                <Button
                    size='small'
                    startIcon={<Add />}
                    onClick={() => {
                        setAdding(true);
                        playFrom(before);
                    }}
                    sx={actionSx}
                >
                    {t('addMove')}
                </Button>
            </Stack>
            {menu && (
                <VariationMenu
                    chess={chess}
                    expected={expected}
                    variation={menu.move}
                    anchor={menu.anchor}
                    onClose={() => setMenu(undefined)}
                    onDeleted={() => {
                        setMenu(undefined);
                        countDeletion();
                    }}
                />
            )}
            {waiting && <Note>{t('addMoveHelp')}</Note>}
            {!waiting && alternatives.length === 0 && <Note>{t('noAlternatives')}</Note>}
            <TextEntry
                // Clear input errors when the author selects another move.
                key={answer ? `${answer === expected ? 'main' : 'answer'}/${answer.san}` : 'other'}
                id={fieldId}
                label={answer ? t('moveFeedback', { move: moveLabel(answer) }) : t('otherFeedback')}
                placeholder={t('optional')}
                rows={2}
                value={answer ? readMoveTexts(answer).comment : readMoveTexts(expected).wrong}
                write={(text) =>
                    answer
                        ? binding.setTexts(answer, { comment: text })
                        : binding.setTexts(expected, { wrong: text })
                }
                onFocus={() => show(answer ?? before)}
            />
            {alternative && (
                <>
                    <Stack direction='row' sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                        <FormControlLabel
                            control={
                                <Checkbox
                                    size='small'
                                    checked={readMoveTexts(alternative).accepted === true}
                                    onChange={(_, accepted) =>
                                        binding.setTexts(alternative, { accepted })
                                    }
                                    sx={{ p: 0.5 }}
                                />
                            }
                            label={t('accept')}
                            slotProps={{ typography: { variant: 'body2' } }}
                            sx={{
                                ml: -0.5,
                                mr: 0.25,
                                minHeight: 32,
                                '@media (pointer: coarse)': { minHeight: 44 },
                            }}
                        />
                        <HelpButton topic={t('accept')}>
                            <Typography variant='body2'>
                                {tHelp('accept', {
                                    move: moveLabel(alternative),
                                    main: moveLabel(expected),
                                })}
                            </Typography>
                        </HelpButton>
                        {alternative.next && (
                            <Button
                                size='small'
                                endIcon={<ChevronRight />}
                                onClick={() => show(alternative.next)}
                                sx={{ ...actionSx, ml: 'auto' }}
                            >
                                {t('openLine')}
                            </Button>
                        )}
                    </Stack>
                    {!alternative.next && current === alternative && <Note>{t('addReply')}</Note>}
                </>
            )}
        </Stack>
    );
}

const actionSx = {
    minHeight: 28,
    py: 0,
    '@media (pointer: coarse)': { minHeight: 44 },
};

function MoveChip({
    label,
    name,
    title,
    pressed,
    accepted = false,
    onClick,
    onMenu,
}: {
    label: string;
    /** The accessible name must include the visible label. */
    name?: string;
    title?: string;
    pressed: boolean;
    accepted?: boolean;
    onClick: () => void;
    /** Omit to use the browser context menu. */
    onMenu?: (anchor: HTMLElement) => void;
}) {
    const t = useTranslations('study.edit.steps');
    return (
        <Chip
            component='button'
            type='button'
            variant='outlined'
            label={label}
            aria-label={name}
            title={title ?? name}
            icon={
                accepted ? (
                    <Check color='success' fontSize='small' titleAccess={t('accepted')} />
                ) : undefined
            }
            aria-pressed={pressed}
            aria-keyshortcuts={onMenu ? 'Shift+F10' : undefined}
            onClick={onClick}
            onContextMenu={(event: React.MouseEvent<HTMLElement>) => {
                if (!onMenu) return;
                event.preventDefault();
                onMenu(event.currentTarget);
            }}
            onKeyDown={(event: React.KeyboardEvent<HTMLElement>) => {
                // Some platforms skip the context menu event for this key.
                if (!onMenu || !event.shiftKey || event.key !== 'F10') return;
                event.preventDefault();
                onMenu(event.currentTarget);
            }}
            sx={{
                height: 28,
                borderRadius: 1,
                '& .MuiChip-label': { px: 1 },
                '@media (pointer: coarse)': { height: 44 },
                '&[aria-pressed="true"], &[aria-pressed="true"]:hover': {
                    borderColor: 'primary.main',
                    bgcolor: (theme: Theme) =>
                        theme.alpha((theme.vars ?? theme).palette.primary.main, 0.12),
                },
            }}
        />
    );
}

function FieldLabel({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
    return (
        <Typography
            component='label'
            htmlFor={htmlFor}
            variant='caption'
            color='text.secondary'
            sx={{ flexShrink: 0 }}
        >
            {children}
        </Typography>
    );
}

function Note({ children }: { children: ReactNode }) {
    return (
        <Typography variant='body2' color='text.secondary'>
            {children}
        </Typography>
    );
}
