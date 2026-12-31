import { BlockBoardKeyboardShortcuts } from '@/board/pgn/PgnBoard';
import { MoveTextSlot } from '@/board/pgn/pgnText/MoveTextSlot';
import { Chess, EventType, Move } from '@jackstenglein/chess';
import { Stack, TextField, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import {
    ReactNode,
    useCallback,
    useEffect,
    useMemo,
    useReducer,
    useState,
    useSyncExternalStore,
} from 'react';
import {
    BoundBoard,
    ItemPlan,
    readIntro,
    readLesson,
    readMoveTexts,
    TextResult,
    UnsafeText,
} from '../courseEditor';
import { LessonStart, StepKindToggle } from './StepKind';

interface TextEditorProps {
    chess: Chess;
    binding: BoundBoard;
    plan: ItemPlan;
}

export function ChapterTextProvider({
    chess,
    binding,
    plan,
    children,
}: TextEditorProps & { children: ReactNode }) {
    const subscribe = useCallback(
        (notify: () => void) => {
            const observer = {
                types: [
                    EventType.LegalMove,
                    EventType.Initialized,
                    EventType.DeleteMove,
                    EventType.DeleteBeforeMove,
                ],
                handler: notify,
            };
            chess.addObserver(observer);
            return () => chess.removeObserver(observer);
        },
        [chess],
    );
    const read = useCallback(() => chess.currentMove(), [chess]);
    const move = useSyncExternalStore(subscribe, read, read);
    const slot = useMemo(
        () => ({
            move,
            field: <ChapterText chess={chess} binding={binding} plan={plan} move={move} />,
        }),
        [binding, chess, move, plan],
    );
    return <MoveTextSlot.Provider value={slot}>{children}</MoveTextSlot.Provider>;
}

function ChapterText({ chess, binding, plan, move }: TextEditorProps & { move: Move | null }) {
    const t = useTranslations('study.edit');
    const [, refresh] = useReducer((tick: number) => tick + 1, 0);
    useEffect(() => {
        const observer = {
            types: [
                EventType.UpdateCommand,
                EventType.UpdateComment,
                EventType.PromoteVariation,
                // These can replace the next move while the selected position stays the same.
                EventType.DeleteMove,
                EventType.Initialized,
            ],
            handler: refresh,
        };
        chess.addObserver(observer);
        return () => chess.removeObserver(observer);
    }, [chess]);

    const lesson = plan.mode === 'lesson' ? readLesson(chess, plan) : undefined;
    const onMainLine = !move || !!lesson?.step(move);
    const parent = lesson && !onMainLine ? chess.getVariantParent(move) : null;
    const replaced = parent && lesson?.step(parent);
    const answer =
        replaced?.by === 'student' &&
        !replaced.guided &&
        replaced.answered.some((entry) => entry.move === move);

    // The PGN stores the hint and wrong-move feedback on the solution move.
    const nextMove = onMainLine ? chess.nextMove(move) : null;
    const next = nextMove ? lesson?.step(nextMove) : undefined;
    const studentToMove =
        !!lesson &&
        onMainLine &&
        (next ? next.by === 'student' : chess.turn(move) === plan.side[0]);
    return (
        <Stack
            sx={{
                p: '2px',
                gap: 1.5,
                pt: answer ? 1 : undefined,
                pb: answer || studentToMove ? 1 : undefined,
            }}
        >
            {move ? (
                <TextEntry
                    label={t(answer ? 'variation' : 'comment')}
                    outlinedLabel={answer}
                    value={readMoveTexts(move).comment}
                    write={(comment) => binding.setTexts(move, { comment })}
                />
            ) : (
                <TextEntry
                    label={t('intro')}
                    value={readIntro(chess)}
                    write={(intro) => binding.setIntro(intro)}
                />
            )}
            {studentToMove && next && (
                <StepKindToggle
                    guided={next.guided}
                    onChange={(step) => binding.setTexts(next.expected, { step })}
                />
            )}
            {studentToMove && next && !next.guided && (
                <>
                    <TextEntry
                        label={t('hint')}
                        placeholder={t('hintPlaceholder')}
                        outlinedLabel
                        rows={2}
                        value={next.texts.hint}
                        write={(hint) => binding.setTexts(next.expected, { hint })}
                    />
                    <TextEntry
                        label={t('wrong')}
                        outlinedLabel
                        rows={1}
                        value={next.texts.wrong}
                        write={(wrong) => binding.setTexts(next.expected, { wrong })}
                    />
                </>
            )}
            {studentToMove && !next && (
                <Typography variant='caption' color='text.secondary' sx={{ px: 0.5 }}>
                    {t('hintNeedsMove')}
                </Typography>
            )}
            {lesson && onMainLine && (
                <LessonStart
                    lesson={lesson}
                    position={move}
                    onChange={(start, skip) => binding.setStart(start, skip)}
                />
            )}
        </Stack>
    );
}

export function TextEntry({
    id,
    label,
    placeholder,
    outlinedLabel,
    rows,
    value,
    write,
    onFocus,
}: {
    /** Connects an external label to this field. */
    id?: string;
    label: string;
    placeholder?: string;
    outlinedLabel?: boolean;
    /** Fixed height until focus. Defaults to the height of the text. */
    rows?: number;
    value: string;
    write: (text: string) => TextResult;
    onFocus?: () => void;
}) {
    const t = useTranslations('study.edit');
    const [found, setFound] = useState<UnsafeText['found']>();
    const [focused, setFocused] = useState(false);
    const labelled = Boolean(outlinedLabel) || id !== undefined;
    return (
        <TextField
            id={id}
            multiline
            fullWidth
            size='small'
            label={outlinedLabel ? label : undefined}
            placeholder={placeholder ?? (labelled ? undefined : label)}
            value={value}
            minRows={rows}
            maxRows={rows && focused ? 6 : rows}
            onFocus={() => {
                setFocused(true);
                onFocus?.();
            }}
            onBlur={() => setFocused(false)}
            onChange={(event) => {
                const result = write(event.target.value);
                setFound(
                    !result.ok && result.error.kind === 'unsafeText'
                        ? result.error.found
                        : undefined,
                );
            }}
            error={!!found}
            helperText={found && t('unsafeText', { token: found })}
            slotProps={{
                htmlInput: { 'aria-label': label, className: BlockBoardKeyboardShortcuts },
                inputLabel: { shrink: true },
                input: {
                    sx: {
                        typography: 'body2',
                        p: labelled ? (outlinedLabel ? 1 : '6px 8px') : '4px',
                        // iOS zooms in on focused fields with smaller text.
                        ...(id !== undefined && {
                            '@media (pointer: coarse)': { fontSize: '1rem' },
                        }),
                    },
                },
            }}
        />
    );
}
