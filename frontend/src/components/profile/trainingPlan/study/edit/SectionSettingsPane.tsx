import { BlockBoardKeyboardShortcuts } from '@/board/pgn/PgnBoard';
import { ArrowDownward, ArrowUpward, Close } from '@mui/icons-material';
import {
    Box,
    Button,
    Checkbox,
    FormControlLabel,
    IconButton,
    Stack,
    Theme,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { ReactNode, useEffect, useId, useRef } from 'react';
import {
    CourseOutline,
    CourseRef,
    DEFAULT_OFFERED_MODES,
    EditOp,
    ITEM_MODES,
    ItemMode,
    SECTION_DESCRIPTION_LIMIT,
    SectionId,
    SectionSettings,
    SectionView,
} from '../courseEditor';
import { CommitField } from '../manage/CommitField';
import { CompactSelect } from '../manage/ItemSelects';

/** The course may have changed since the Reader loaded this chapter. */
export interface SectionTarget {
    course: CourseRef;
    id: SectionId;
    /** Fallback for sections that only get an ID when the editor opens. */
    itemKey: string;
}

/** Never match a section of another course, because copies can share section IDs. */
export function findSection(
    { ref, sections }: Pick<CourseOutline, 'ref' | 'sections'>,
    { course, id, itemKey }: SectionTarget,
): SectionView | undefined {
    if (ref.type !== course.type || ref.id !== course.id) return undefined;
    return (
        sections.find((section) => section.id === id) ??
        sections.find((section) => section.items.some((item) => item.key === itemKey))
    );
}

const TOUCH = { '@media (pointer: coarse)': { width: 44, height: 44 } };

interface SectionSettingsPaneProps {
    target: SectionTarget;
    outline: CourseOutline;
    apply: (op: EditOp) => boolean;
    disabled: boolean;
    onClose: () => void;
}

/** The chapter editor saves these settings with the rest of the draft. */
export function SectionSettingsPane({
    target,
    outline,
    onClose,
    ...props
}: SectionSettingsPaneProps) {
    const t = useTranslations('study.edit.section');
    const tm = useTranslations('study.manage');
    const titleId = useId();
    const heading = useRef<HTMLHeadingElement>(null);
    // The button that opens the pane is in the catalog, on the other side of the board.
    useEffect(() => heading.current?.focus({ preventScroll: true }), []);
    const section = findSection(outline, target);

    return (
        <Stack
            component='section'
            aria-labelledby={titleId}
            className={BlockBoardKeyboardShortcuts}
            data-testid='section-settings'
            sx={{
                flex: '1 1 0',
                minHeight: 0,
                overflowY: 'auto',
                px: 1.5,
                py: 1,
                gap: 1.5,
                '& > *': { flexShrink: 0 },
            }}
        >
            <Stack direction='row' sx={{ alignItems: 'center', gap: 1 }}>
                <Typography
                    ref={heading}
                    id={titleId}
                    tabIndex={-1}
                    variant='subtitle1'
                    component='h2'
                    sx={{ flexGrow: 1, minWidth: 0, fontWeight: 500, outline: 'none' }}
                >
                    {t('title')}
                </Typography>
                <IconButton size='small' aria-label={t('close')} onClick={onClose} sx={TOUCH}>
                    <Close fontSize='small' />
                </IconButton>
            </Stack>
            {section ? (
                <SectionFields {...props} outline={outline} section={section} />
            ) : (
                <Typography variant='body2'>{tm('errors.missing')}</Typography>
            )}
        </Stack>
    );
}

function SectionFields({
    outline,
    section,
    apply,
    disabled,
}: Pick<SectionSettingsPaneProps, 'outline' | 'apply' | 'disabled'> & { section: SectionView }) {
    const t = useTranslations('study.edit.section');
    const te = useTranslations('study.edit');
    const tm = useTranslations('study.manage');
    const courseMode = outline.settings.defaultMode;
    const opening = section.defaultMode ?? courseMode;
    const change = (settings: Partial<SectionSettings>) =>
        apply({ type: 'setSectionSettings', section: section.id, settings });
    const rename = (value: string) => {
        const name = value.replace(/\s+/g, ' ').trim();
        // An empty title restores the stored one.
        return (
            !name ||
            name === section.name ||
            apply({ type: 'renameSection', section: section.id, name })
        );
    };

    return (
        <>
            {/* The field wraps a long title. Enter commits it, as in a single-line field. */}
            <Box
                onKeyDownCapture={(event) => {
                    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
                    event.preventDefault();
                    (event.target as HTMLElement).blur();
                }}
            >
                <CommitField
                    fullWidth
                    multiline
                    size='small'
                    label={t('name')}
                    value={section.name}
                    disabled={disabled}
                    slotProps={{ htmlInput: { className: BlockBoardKeyboardShortcuts } }}
                    onCommit={rename}
                />
            </Box>
            <CommitField
                fullWidth
                multiline
                maxRows={8}
                size='small'
                label={t('description')}
                helperText={t('descriptionHelp')}
                value={section.description ?? ''}
                disabled={disabled}
                slotProps={{
                    htmlInput: {
                        className: BlockBoardKeyboardShortcuts,
                        maxLength: SECTION_DESCRIPTION_LIMIT,
                    },
                }}
                onCommit={(text) => change({ description: text.trim() || undefined })}
            />
            <Stack sx={{ gap: 0.5 }}>
                <CompactSelect<ItemMode | 'inherit'>
                    label={te('opensIn')}
                    value={section.defaultMode ?? 'inherit'}
                    choices={['inherit', ...ITEM_MODES]}
                    labelOf={(mode) =>
                        mode === 'inherit'
                            ? t('courseDefault', {
                                  mode: courseMode
                                      ? tm(`modes.${courseMode}`)
                                      : tm('settings.automatic'),
                              })
                            : tm(`modes.${mode}`)
                    }
                    disabled={disabled}
                    onChange={(mode) =>
                        change({ defaultMode: mode === 'inherit' ? undefined : mode })
                    }
                />
                {!opening && (
                    <Typography variant='caption' color='text.secondary'>
                        {tm('settings.automaticHelper')}
                    </Typography>
                )}
            </Stack>
            <OfferedModes
                section={section}
                opening={opening}
                inherited={outline.settings.offeredModes ?? DEFAULT_OFFERED_MODES}
                disabled={disabled}
                onChange={(offeredModes) => change({ offeredModes })}
            />
            <Typography variant='caption' color='text.secondary'>
                {t('modesHelp')}
            </Typography>
            <SectionOrder outline={outline} section={section} apply={apply} disabled={disabled} />
        </>
    );
}

function OfferedModes({
    section,
    opening,
    inherited,
    disabled,
    onChange,
}: {
    section: SectionView;
    /** Undefined when the position decides how each item opens. */
    opening: ItemMode | undefined;
    /** The course's list, which applies until the chapter has its own. */
    inherited: readonly ItemMode[];
    disabled: boolean;
    onChange: (modes: ItemMode[] | undefined) => boolean;
}) {
    const t = useTranslations('study.edit');
    const tm = useTranslations('study.manage');
    const id = useId();
    const group = useRef<HTMLDivElement>(null);
    const offered = section.offeredModes ?? inherited;
    const openingModes = new Set(
        opening
            ? [opening]
            : section.items.flatMap((item) =>
                  item.settings.mode === 'inherit' ? [item.plan.mode] : [],
              ),
    );
    // Items that open in different modes share no mode to lock.
    const locked = openingModes.size === 1 ? [...openingModes][0] : undefined;
    const setOffered = (mode: ItemMode, checked: boolean) =>
        onChange(
            ITEM_MODES.filter(
                (choice) =>
                    choice !== locked && (choice === mode ? checked : offered.includes(choice)),
            ),
        );

    return (
        <Stack
            ref={group}
            role='group'
            tabIndex={-1}
            aria-label={t('availableModes')}
            aria-describedby={section.offeredModes ? undefined : `${id}-default`}
            sx={{ gap: 0.25, outline: 'none' }}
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
                <Typography variant='caption' color='text.secondary'>
                    {t('availableModes')}
                </Typography>
                {section.offeredModes ? (
                    <Button
                        size='small'
                        disabled={disabled}
                        onClick={() => {
                            // The button disappears, so keep keyboard focus in the group.
                            if (onChange(undefined)) group.current?.focus();
                        }}
                        sx={{
                            minHeight: 28,
                            py: 0,
                            px: 0.5,
                            textTransform: 'none',
                            fontSize: 'caption.fontSize',
                            '@media (pointer: coarse)': { minHeight: 44 },
                        }}
                    >
                        {tm('selected.useCourseDefault')}
                    </Button>
                ) : (
                    <Typography id={`${id}-default`} variant='caption' color='text.secondary'>
                        {tm('modes.inherit')}
                    </Typography>
                )}
            </Stack>
            <Stack direction='row' sx={{ gap: 0.5, flexWrap: 'wrap' }}>
                {ITEM_MODES.map((mode) => {
                    const required = mode === locked;
                    const checked = required || offered.includes(mode);
                    const selected = checked && !disabled;
                    return (
                        <FormControlLabel
                            key={mode}
                            disabled={disabled || required}
                            title={required ? tm('selected.opensFirst') : undefined}
                            label={tm(`modes.${mode}`)}
                            control={
                                <Checkbox
                                    size='small'
                                    checked={checked}
                                    onChange={(_, next) => setOffered(mode, next)}
                                    sx={{
                                        p: 0.25,
                                        '& .MuiSvgIcon-root': { fontSize: 18 },
                                        ...(selected && {
                                            '&.Mui-disabled': { color: 'primary.main' },
                                        }),
                                    }}
                                />
                            }
                            slotProps={{ typography: { variant: 'body2' } }}
                            sx={{
                                flex: '1 1 auto',
                                justifyContent: 'center',
                                minHeight: 32,
                                m: 0,
                                pl: 0.5,
                                pr: 0.75,
                                '@media (pointer: coarse)': { minHeight: 44 },
                                border: 1,
                                borderColor: selected ? 'primary.main' : 'divider',
                                borderRadius: 1,
                                ...(selected && {
                                    bgcolor: (theme: Theme) =>
                                        theme.alpha(
                                            (theme.vars ?? theme).palette.primary.main,
                                            0.12,
                                        ),
                                    // The locked tile is part of the choice, so it is not dimmed.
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

/** Skip empty sections when numbering and moving chapters in the Reader. */
function SectionOrder({
    outline,
    section,
    apply,
    disabled,
}: Pick<SectionSettingsPaneProps, 'outline' | 'apply' | 'disabled'> & { section: SectionView }) {
    const t = useTranslations('study.edit.section');
    const { sections } = outline;
    const shown = sections.filter((s) => s.items.length > 0 || s.id === section.id);
    const index = shown.findIndex((s) => s.id === section.id);
    const previous = shown.at(index - 1);
    const next = shown.at(index + 1);
    const move = (before: SectionView | undefined) =>
        apply({ type: 'moveSection', section: section.id, before: before?.id });

    return (
        <Stack direction='row' sx={{ alignItems: 'center', gap: 0.5 }}>
            <Typography
                role='status'
                variant='caption'
                color='text.secondary'
                sx={{ flexGrow: 1, minWidth: 0 }}
            >
                {t('position', { position: index + 1, total: shown.length })}
            </Typography>
            <OrderButton
                label={t('moveUp')}
                disabled={disabled}
                end={index === 0}
                onMove={() => move(previous)}
            >
                <ArrowUpward fontSize='small' />
            </OrderButton>
            <OrderButton
                label={t('moveDown')}
                disabled={disabled}
                end={index === shown.length - 1}
                onMove={() => next && move(sections.at(sections.indexOf(next) + 1))}
            >
                <ArrowDownward fontSize='small' />
            </OrderButton>
        </Stack>
    );
}

function OrderButton({
    label,
    disabled,
    end,
    onMove,
    children,
}: {
    label: string;
    disabled: boolean;
    /** At either end, keep the button focusable for repeated keyboard moves. */
    end: boolean;
    onMove: () => void;
    children: ReactNode;
}) {
    return (
        <IconButton
            size='small'
            aria-label={label}
            title={label}
            disabled={disabled}
            aria-disabled={end || undefined}
            onClick={() => {
                if (!end) onMove();
            }}
            sx={{ ...TOUCH, '&[aria-disabled="true"]': { color: 'action.disabled' } }}
        >
            {children}
        </IconButton>
    );
}
