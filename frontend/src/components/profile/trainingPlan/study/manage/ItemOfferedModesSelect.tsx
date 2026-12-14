import { LockOutlined } from '@mui/icons-material';
import { Button, Checkbox, FormControlLabel, Stack, Theme, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { ReactNode, useId, useRef } from 'react';
import { chapterModes, EditOp, ITEM_MODES, ItemMode, ItemView, OfferedMode } from '../courseEditor';

interface ItemOfferedModesSelectProps {
    item: Pick<ItemView, 'id' | 'pgn' | 'plan' | 'settings'>;
    /** Override the item's planned mode when previewing another opening mode. */
    openingMode?: ItemMode;
    /** Section choices take precedence over course choices. */
    sectionModes?: ItemMode[];
    courseModes: OfferedMode[] | undefined;
    apply: (op: EditOp) => boolean;
    disabled?: boolean;
    compact?: { label: string; help: ReactNode };
}

/** Students must always be able to use the opening mode. */
export function ItemOfferedModesSelect({
    item,
    openingMode,
    sectionModes,
    courseModes,
    apply,
    disabled = false,
    compact,
}: ItemOfferedModesSelectProps) {
    const t = useTranslations('study.manage');
    const id = useId();
    const group = useRef<HTMLDivElement>(null);
    const opening = openingMode ?? item.plan.mode;
    const inherited = item.settings.offeredModes === undefined;
    const available = chapterModes(opening, {
        item,
        section: { offeredModes: sectionModes },
        course: { offeredModes: courseModes },
    });

    const save = (settings: Extract<EditOp, { type: 'setItemSettings' }>['settings']) =>
        apply({ type: 'setItemSettings', items: [item.id], settings });
    const setOffered = (mode: ItemMode, checked: boolean) =>
        save({
            // The list excludes the opening mode, so save a preview override separately.
            ...(opening !== item.plan.mode && { mode: opening }),
            offeredModes: ITEM_MODES.filter(
                (choice) =>
                    choice !== opening && (choice === mode ? checked : available.includes(choice)),
            ),
        });

    return (
        <Stack
            ref={group}
            role='group'
            tabIndex={-1}
            aria-label={compact?.label ?? t('selected.offeredModes')}
            aria-describedby={inherited ? `${id}-default` : undefined}
            sx={{ gap: compact ? 0.25 : 0.5, outline: 'none' }}
        >
            <Stack
                direction='row'
                sx={{
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    columnGap: 1,
                    minHeight: 28,
                }}
            >
                <Stack direction='row' sx={{ alignItems: 'center' }}>
                    <Typography variant='caption' color='text.secondary'>
                        {compact?.label ?? t('settings.offeredModes')}
                    </Typography>
                    {compact?.help}
                </Stack>
                {inherited ? (
                    <Typography id={`${id}-default`} variant='caption' color='text.secondary'>
                        {t(sectionModes ? 'modeDefaults.sectionName' : 'modes.inherit')}
                    </Typography>
                ) : (
                    <Button
                        size='small'
                        disabled={disabled}
                        onClick={() => {
                            // The button disappears, so keep keyboard focus in the group.
                            if (save({ offeredModes: undefined })) group.current?.focus();
                        }}
                        sx={{
                            minHeight: 28,
                            py: 0,
                            px: 0.5,
                            textTransform: 'none',
                            ...(compact && {
                                fontSize: 'caption.fontSize',
                                '@media (pointer: coarse)': { minHeight: 44 },
                            }),
                        }}
                    >
                        {t(
                            sectionModes
                                ? 'selected.useSectionDefault'
                                : 'selected.useCourseDefault',
                        )}
                    </Button>
                )}
            </Stack>
            <Stack direction='row' sx={{ gap: compact ? 0.5 : 1, flexWrap: 'wrap' }}>
                {ITEM_MODES.map((mode) => {
                    const locked = mode === opening;
                    const checked = available.includes(mode);
                    const selected = checked && !disabled;
                    const label = t(`modes.${mode}`);
                    return (
                        <FormControlLabel
                            key={mode}
                            disabled={disabled || locked}
                            title={compact && locked ? t('selected.opensFirst') : undefined}
                            control={
                                <Checkbox
                                    size='small'
                                    checked={checked}
                                    onChange={(_, next) => setOffered(mode, next)}
                                    slotProps={{
                                        input: {
                                            'aria-label': label,
                                            'aria-describedby': locked
                                                ? `${id}-required`
                                                : undefined,
                                        },
                                    }}
                                    sx={{
                                        p: compact ? 0.25 : 0.5,
                                        ...(compact && {
                                            '& .MuiSvgIcon-root': { fontSize: 18 },
                                        }),
                                        ...(selected && {
                                            '&.Mui-disabled': { color: 'primary.main' },
                                        }),
                                    }}
                                />
                            }
                            label={
                                <>
                                    {label}
                                    {locked && (
                                        <LockOutlined
                                            sx={{
                                                fontSize: 14,
                                                ml: 0.5,
                                                verticalAlign: 'text-bottom',
                                            }}
                                        />
                                    )}
                                    {locked && (
                                        <Typography
                                            id={`${id}-required`}
                                            component='span'
                                            variant='caption'
                                            sx={{
                                                // Hidden text still describes the checkbox.
                                                display: compact ? 'none' : 'block',
                                                lineHeight: 1.2,
                                            }}
                                        >
                                            {t('selected.opensFirst')}
                                        </Typography>
                                    )}
                                </>
                            }
                            slotProps={{ typography: { variant: 'body2' } }}
                            sx={{
                                flex: '1 1 auto',
                                minHeight: 44,
                                m: 0,
                                pl: 0.5,
                                pr: 1,
                                ...(compact && {
                                    justifyContent: 'center',
                                    minHeight: 32,
                                    pr: 0.75,
                                    '@media (pointer: coarse)': { minHeight: 44 },
                                }),
                                border: 1,
                                borderColor: selected ? 'primary.main' : 'divider',
                                borderRadius: 1,
                                ...(selected && {
                                    bgcolor: (theme: Theme) =>
                                        theme.alpha(
                                            (theme.vars ?? theme).palette.primary.main,
                                            locked ? 0.28 : 0.12,
                                        ),
                                    '& .MuiFormControlLabel-label.Mui-disabled': {
                                        color: 'text.primary',
                                    },
                                }),
                                '&:has(:focus-visible)': {
                                    outline: '2px solid',
                                    outlineColor: 'primary.main',
                                    outlineOffset: 2,
                                },
                            }}
                        />
                    );
                })}
            </Stack>
        </Stack>
    );
}
