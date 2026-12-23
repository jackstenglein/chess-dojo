import { useAuth } from '@/auth/Auth';
import { SettingsOutlined } from '@mui/icons-material';
import {
    Button,
    Divider,
    FormControlLabel,
    IconButton,
    Popover,
    Slider,
    Stack,
    Switch,
    Typography,
    useMediaQuery,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { CSSProperties, useId, useState } from 'react';
import { useLocalStorage } from 'usehooks-ts';
import { z } from 'zod';

const MIN = 12;
const MAX = 32;

// With no saved size, use the viewport width.
const schema = z.number().int().min(MIN).max(MAX).nullable().catch(null);
const deserialize = (stored: string) => schema.parse(JSON.parse(stored));

function useAutomaticSize() {
    const tablet = useMediaQuery('(min-width:600px)');
    const fhd = useMediaQuery('(min-width:1920px)');
    const qhd = useMediaQuery('(min-width:2560px)');
    if (qhd) return 24;
    if (fhd) return 20;
    return tablet ? 18 : 16;
}

/** This account's text size in pixels for Read, Solve and Lesson in this browser. */
export function useReaderTextSize() {
    const { user } = useAuth();
    const automaticSize = useAutomaticSize();
    const [stored, change] = useLocalStorage<number | null>(
        `study.readerTextSize:${user?.username ?? ''}`,
        null,
        { deserializer: deserialize, initializeWithValue: false },
    );
    return { size: stored ?? automaticSize, change, reset: () => change(null) };
}

const ALWAYS_SHOW_HINTS = true;
const hintsSchema = z.boolean().catch(ALWAYS_SHOW_HINTS);

/** Whether to show hints at the start of each turn for this account in this browser. */
export function useAlwaysShowHints() {
    const { user } = useAuth();
    return useLocalStorage<boolean>(
        `study.alwaysShowHints:${user?.username ?? ''}`,
        ALWAYS_SHOW_HINTS,
        {
            deserializer: (stored) => hintsSchema.parse(JSON.parse(stored)),
            initializeWithValue: false,
        },
    );
}

/** The footer stretches these buttons to the height of the mode choices beside them. */
export const footerButtonSx = {
    border: 1,
    borderColor: 'divider',
    borderRadius: 1,
    width: 38,
    minHeight: 38,
    '@container study-footer (max-width: 380px)': { width: 34 },
};

/** Set the size inline so dragging the slider doesn't generate a CSS class per step. */
export function readerTextStyle(size: number) {
    return { '--reader-text-size': `${size / 16}rem` } as CSSProperties;
}

/** Applies the Reader text size to the text in a container, but not to its buttons. */
export const readerTextSx = {
    '& .MuiTypography-root': { fontSize: 'var(--reader-text-size)' },
};

export function ReaderTextSettings({
    size,
    change,
    reset,
    hints,
    container,
}: ReturnType<typeof useReaderTextSize> & {
    /** Only Lesson shows or resets the hint setting. */
    hints?: { always: boolean; change: (always: boolean) => void };
    container: () => HTMLElement;
}) {
    const t = useTranslations('study.bookView');
    const tLesson = useTranslations('study.lesson');
    const settingsLabel = useTranslations('navbar')('settings');
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const titleId = useId();
    const sizeLabelId = useId();

    return (
        <>
            <IconButton
                size='small'
                sx={footerButtonSx}
                title={settingsLabel}
                aria-label={settingsLabel}
                aria-haspopup='dialog'
                aria-expanded={Boolean(anchor)}
                onClick={(event) => setAnchor(event.currentTarget)}
                data-testid='study-text-settings'
            >
                <SettingsOutlined fontSize='small' />
            </IconButton>
            <Popover
                open={Boolean(anchor)}
                anchorEl={anchor}
                container={container}
                onClose={() => setAnchor(null)}
                anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
                transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                slotProps={{
                    paper: {
                        role: 'dialog',
                        'aria-labelledby': titleId,
                        sx: { mt: -0.75, width: 320, p: 2, border: 1, borderColor: 'divider' },
                    },
                }}
            >
                <Stack spacing={1.5}>
                    <Stack
                        direction='row'
                        sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                    >
                        <Typography id={titleId} variant='subtitle1' sx={{ fontWeight: 600 }}>
                            {settingsLabel}
                        </Typography>
                        <Button
                            size='small'
                            onClick={() => {
                                reset();
                                hints?.change(ALWAYS_SHOW_HINTS);
                            }}
                        >
                            {t('reset')}
                        </Button>
                    </Stack>
                    <Stack>
                        <Stack
                            direction='row'
                            sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}
                        >
                            <Typography id={sizeLabelId} variant='subtitle2'>
                                {t('size')}
                            </Typography>
                            <Typography
                                component='output'
                                variant='body2'
                                sx={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                                {t('sizeValue', { size })}
                            </Typography>
                        </Stack>
                        <Slider
                            min={MIN}
                            max={MAX}
                            step={1}
                            value={size}
                            aria-labelledby={sizeLabelId}
                            getAriaValueText={(value) => t('sizeValue', { size: value })}
                            onChange={(_, value) => change(value)}
                            sx={{ mx: 1, width: 'calc(100% - 16px)' }}
                        />
                    </Stack>
                    {hints && (
                        <>
                            <Divider />
                            <FormControlLabel
                                labelPlacement='start'
                                label={
                                    <Typography variant='subtitle2'>
                                        {tLesson('alwaysShowHints')}
                                    </Typography>
                                }
                                control={
                                    <Switch
                                        checked={hints.always}
                                        onChange={(_, checked) => hints.change(checked)}
                                    />
                                }
                                sx={{ m: 0, justifyContent: 'space-between' }}
                            />
                        </>
                    )}
                </Stack>
            </Popover>
        </>
    );
}
