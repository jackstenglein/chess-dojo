import { useAuth } from '@/auth/Auth';
import { readerFontFamily } from '@/board/pgn/boardTools/underboard/settings/viewerSettingsConstants';
import { SettingsOutlined } from '@mui/icons-material';
import {
    Button,
    Divider,
    FormControlLabel,
    IconButton,
    Popover,
    Stack,
    Switch,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { CSSProperties, useId, useState } from 'react';
import { useLocalStorage } from 'usehooks-ts';
import { z } from 'zod';
import {
    MAX_TEXT_SIZE,
    MIN_TEXT_SIZE,
    panelTypography,
    readerTypographyStyle,
    TypographyControls,
    useAutomaticTextSize,
    useBookSettings,
    type ReaderTypography,
} from './ReaderTypography';

// With no saved size, use the viewport width.
const schema = z.number().int().min(MIN_TEXT_SIZE).max(MAX_TEXT_SIZE).nullable().catch(null);
const deserialize = (stored: string) => schema.parse(JSON.parse(stored));

/**
 * Read, Solve and Lesson share one text size per account in this browser.
 * The font and line spacing also apply to Book.
 */
export function useReaderTextSize() {
    const { user } = useAuth();
    const automaticSize = useAutomaticTextSize();
    const [stored, change] = useLocalStorage<number | null>(
        `study.readerTextSize:${user?.username ?? ''}`,
        null,
        { deserializer: deserialize, initializeWithValue: false },
    );
    const [book, changeBook] = useBookSettings();
    return {
        size: stored ?? automaticSize,
        change,
        typography: panelTypography(book),
        changeTypography: (typography: Partial<ReaderTypography>) =>
            changeBook({ ...book, ...typography }),
        reset: () => {
            change(null);
            changeBook({ size: book.size });
        },
    };
}

const ALWAYS_SHOW_HINTS = true;
const hintsSchema = z.boolean().catch(ALWAYS_SHOW_HINTS);

/** Each account can choose whether hints appear at the start of each turn. */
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
export function readerTextStyle({
    size,
    typography,
}: Pick<ReturnType<typeof useReaderTextSize>, 'size' | 'typography'>) {
    return {
        ...readerTypographyStyle(typography),
        '--reader-text-size': `${size / 16}rem`,
    } as CSSProperties;
}

/** Buttons keep their own font when the reader adjusts the text. */
export const readerTextSx = {
    '& .MuiTypography-root': {
        fontFamily: readerFontFamily,
        fontSize: 'var(--reader-text-size)',
        lineHeight: 'var(--reader-line-height)',
    },
    // MUI aligns the alert icon to this line height.
    '& .MuiAlertTitle-root': { lineHeight: 1.5 },
};

export function ReaderTextSettings({
    size,
    change,
    typography,
    changeTypography,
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
                    <TypographyControls
                        typography={typography}
                        onChange={changeTypography}
                        size={size}
                        onSizeChange={change}
                    />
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
