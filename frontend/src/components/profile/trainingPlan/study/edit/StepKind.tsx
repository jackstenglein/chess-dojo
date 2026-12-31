import { BlockBoardKeyboardShortcuts } from '@/board/pgn/PgnBoard';
import { Move } from '@jackstenglein/chess';
import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    Stack,
    Switch,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { moveLabel } from '../bookview/shared';
import { BoundBoard, Lesson, STEP_KINDS, StepKind } from '../courseEditor';
import { FieldSelect } from '../manage/ItemSelects';
import { HelpButton } from './ChapterHelp';

function SmallSwitch({
    label,
    checked,
    onChange,
}: {
    label: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
}) {
    return (
        <FormControlLabel
            label={label}
            control={
                <Switch
                    size='small'
                    checked={checked}
                    onChange={(_, checked) => onChange(checked)}
                />
            }
            slotProps={{ typography: { variant: 'body2' } }}
            sx={{ mx: 0, gap: 0.5, '@media (pointer: coarse)': { minHeight: 44 } }}
        />
    );
}

/** Applies to every guided move in the chapter. */
export function GuidedArrowsSwitch(props: {
    checked: boolean;
    onChange: (checked: boolean) => void;
}) {
    const t = useTranslations('study.edit.stepKinds');
    return <SmallSwitch label={t('arrows')} {...props} />;
}

const buttonSx = { minHeight: 28, py: 0, '@media (pointer: coarse)': { minHeight: 44 } };

/** Choose whether the lesson shows this move or asks for it. */
export function StepKindToggle({
    guided,
    onChange,
}: {
    guided: boolean;
    onChange: (kind: StepKind) => void;
}) {
    const t = useTranslations('study.edit.stepKinds');
    const tOverview = useTranslations('study.overview');
    return (
        <Stack direction='row' sx={{ alignItems: 'center', gap: 0.5 }}>
            <ToggleButtonGroup
                exclusive
                size='small'
                color='primary'
                aria-label={t('label')}
                value={guided ? 'guided' : 'question'}
                onChange={(_, kind: StepKind | null) => kind && onChange(kind)}
                sx={{ '& .MuiToggleButton-root': { ...buttonSx, px: 1.25 } }}
            >
                {STEP_KINDS.map((kind) => (
                    <ToggleButton key={kind} value={kind}>
                        {t(kind)}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
            <HelpButton topic={t('label')}>
                {STEP_KINDS.map((kind) => (
                    <Typography key={kind} variant='body2'>
                        <strong>{t(kind)}</strong>{' '}
                        {t(`help.${kind}`, { continue: tOverview('continue') })}
                    </Typography>
                ))}
            </HelpButton>
        </Stack>
    );
}

/** Set the move type for a range of student moves, replacing individual overrides. */
export function StepRangeDialog({
    lesson,
    steps,
    current,
    onApply,
    onClose,
}: {
    lesson: Lesson;
    /** The student's mainline moves. */
    steps: Move[];
    /** The range starts at this move. */
    current: Move;
    onApply: (moves: Move[], kind: StepKind) => void;
    onClose: () => void;
}) {
    const t = useTranslations('study.edit.stepKinds');
    const tManage = useTranslations('study.manage');
    const [first, setFirst] = useState(() => Math.max(0, steps.indexOf(current)));
    const [chosenLast, setLast] = useState(steps.length - 1);
    const last = Math.max(first, chosenLast);
    const moves = steps.slice(first, last + 1);
    const labelOf = (index: string) => {
        const move = steps[Number(index)];
        return `${moveLabel(move)} · ${t(lesson.step(move)?.guided ? 'guided' : 'question')}`;
    };
    const indexes = steps.map((_, i) => String(i));
    return (
        <Dialog
            open
            fullWidth
            maxWidth='xs'
            onClose={onClose}
            className={BlockBoardKeyboardShortcuts}
            // The board listens for keys on the window.
            onKeyDown={(event) => event.stopPropagation()}
        >
            <DialogTitle>{t('several')}</DialogTitle>
            <DialogContent>
                <Stack direction='row' sx={{ gap: 2, pt: 1 }}>
                    <FieldSelect
                        label={t('first')}
                        value={String(first)}
                        choices={indexes}
                        labelOf={labelOf}
                        onChange={(index) => setFirst(Number(index))}
                    />
                    <FieldSelect
                        label={t('last')}
                        value={String(last)}
                        choices={indexes.slice(first)}
                        labelOf={labelOf}
                        onChange={(index) => setLast(Number(index))}
                    />
                </Stack>
                <Typography variant='body2' color='text.secondary' sx={{ mt: 1.5 }}>
                    {t('count', { count: moves.length })}
                </Typography>
            </DialogContent>
            <DialogActions sx={{ flexWrap: 'wrap' }}>
                <Button onClick={onClose} sx={{ mr: 'auto' }}>
                    {tManage('cancel')}
                </Button>
                {STEP_KINDS.map((kind) => (
                    <Button key={kind} variant='contained' onClick={() => onApply(moves, kind)}>
                        {t(`make.${kind}`)}
                    </Button>
                ))}
            </DialogActions>
        </Dialog>
    );
}

/** Mark the starting position and say what happens to the positions before it. */
export function LessonStart({
    lesson,
    position,
    onChange,
}: {
    lesson: Lesson;
    position: Move | null;
    onChange: BoundBoard['setStart'];
}) {
    const t = useTranslations('study.edit.stepKinds');
    const { start } = lesson;
    const clickThrough = !!lesson.leadIn;
    const here = position === start;
    if (here && !start) return null;
    const earlier = !!start && (!position || position.ply < start.ply);
    return (
        <Stack
            direction='row'
            sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 1, minWidth: 0 }}
        >
            {start && (here || earlier) && (
                <Typography variant='body2' color='text.secondary'>
                    {here
                        ? t('startsHere')
                        : t(clickThrough ? 'earlier' : 'skipped', { move: moveLabel(start) })}
                </Typography>
            )}
            {here ? (
                <Button size='small' onClick={() => onChange(null)} sx={buttonSx}>
                    {t('startAtBeginning')}
                </Button>
            ) : (
                // A lesson needs a move after its start.
                (!position || position.next) && (
                    <Button size='small' onClick={() => onChange(position)} sx={buttonSx}>
                        {t('startHere')}
                    </Button>
                )
            )}
            {here && (
                <SmallSwitch
                    label={t('clickThrough')}
                    checked={clickThrough}
                    onChange={(shown) => onChange(start, !shown)}
                />
            )}
        </Stack>
    );
}
