import { useAuth } from '@/auth/Auth';
import { CloseFullscreen, Fullscreen, SettingsOutlined } from '@mui/icons-material';
import {
    Button,
    Divider,
    IconButton,
    Popover,
    Slider,
    Stack,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
    useMediaQuery,
    type SxProps,
    type Theme,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { ReactNode, useEffect, useId, useState } from 'react';
import { useLocalStorage } from 'usehooks-ts';
import { z } from 'zod';
import { footerButtonSx } from '../ReaderTextSettings';
import type { useBookWidth } from './BookWidth';

const fonts = ['roboto', 'literata', 'sourceSerif4'] as const;
const spacing = ['compact', 'regular', 'loose'] as const;
const schema = z.object({
    // Settings saved with the former 'default' font also resolve to Source Serif 4.
    font: z.enum(fonts).catch('sourceSerif4'),
    // With no saved size, use the viewport width.
    size: z.number().int().min(12).max(32).optional().catch(undefined),
    spacing: z.enum(spacing).catch('regular'),
});
type Settings = z.infer<typeof schema>;
const defaults: Settings = schema.parse({});
const deserialize = (stored: string) => schema.catch(defaults).parse(JSON.parse(stored));

/** The serif faces are declared in BookPane. Roboto is the font of the app theme. */
export const fontFamilies: Record<Settings['font'], string | undefined> = {
    roboto: undefined,
    literata: '"Reader Literata", serif',
    sourceSerif4: '"Reader Source Serif 4", serif',
};

function useAutomaticSize() {
    const tablet = useMediaQuery((theme: Theme) => theme.breakpoints.up('sm'));
    const fhd = useMediaQuery('(min-width:1920px)');
    const qhd = useMediaQuery('(min-width:2560px)');
    if (qhd) return 24;
    if (fhd) return 20;
    return tablet ? 18 : 16;
}

const LEGACY_SHARED_KEY = 'study.bookSettings';

/**
 * Only the first account without its own Book settings inherits the shared settings.
 * Leave the original intact if the browser blocks the transfer.
 */
function moveSharedSettingsToFirstAccount(key: string) {
    try {
        const shared = localStorage.getItem(LEGACY_SHARED_KEY);
        if (shared === null || localStorage.getItem(key) !== null) return;
        if (!schema.safeParse(JSON.parse(shared)).success) return;
        localStorage.setItem(key, shared);
        localStorage.removeItem(LEGACY_SHARED_KEY);
    } catch {
        // The stored JSON may be invalid or local storage unavailable.
    }
}

/** Return this account's browser settings, their setter and the effective size in pixels. */
export function useBookSettings() {
    const { user } = useAuth();
    const username = user?.username;
    const key = `${LEGACY_SHARED_KEY}:${username ?? ''}`;
    const automaticSize = useAutomaticSize();
    // Migrate before useLocalStorage reads the account key.
    useEffect(() => {
        if (username) moveSharedSettingsToFirstAccount(key);
    }, [username, key]);
    const [settings, change] = useLocalStorage(key, defaults, {
        deserializer: deserialize,
        initializeWithValue: false,
    });
    return [settings, change, settings.size ?? automaticSize] as const;
}

function Choices<T extends string>({
    label,
    values,
    selected,
    onSelect,
    name,
    buttonSx,
}: {
    label: string;
    values: readonly T[];
    selected: T;
    onSelect: (value: T) => void;
    name: (value: T) => string;
    buttonSx?: (value: T) => SxProps<Theme>;
}) {
    return (
        <Stack spacing={0.5}>
            <Typography variant='subtitle2'>{label}</Typography>
            <ToggleButtonGroup
                size='small'
                fullWidth
                exclusive
                value={selected}
                aria-label={label}
                onChange={(_, value: T | null) => {
                    if (value !== null) onSelect(value);
                }}
            >
                {values.map((value) => (
                    <ToggleButton key={value} value={value} sx={buttonSx?.(value)}>
                        {name(value)}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
        </Stack>
    );
}

export function BookSettings({
    settings,
    size,
    change,
    width,
    screen,
    toggle,
    container,
    error,
    editButton,
}: {
    settings: Settings;
    size: number;
    change: (settings: Settings) => void;
    width: ReturnType<typeof useBookWidth>;
    screen: boolean;
    toggle: () => void;
    container: () => HTMLElement | null;
    error: string | null;
    /** Shown between the full screen and settings buttons. */
    editButton?: ReactNode;
}) {
    const t = useTranslations('study.bookView');
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const titleId = useId();
    const action = t(screen ? 'exitScreen' : 'screen');
    const sizeLabelId = useId();
    const widthLabelId = useId();
    return (
        <>
            <IconButton
                size='small'
                sx={footerButtonSx}
                title={action}
                aria-label={action}
                aria-pressed={screen}
                onClick={toggle}
            >
                {screen ? <CloseFullscreen fontSize='small' /> : <Fullscreen fontSize='small' />}
            </IconButton>
            {editButton}
            <IconButton
                size='small'
                sx={footerButtonSx}
                title={t('settings')}
                aria-label={t('settings')}
                aria-haspopup='dialog'
                aria-expanded={Boolean(anchor)}
                onClick={(e) => setAnchor(e.currentTarget)}
            >
                <SettingsOutlined fontSize='small' />
            </IconButton>
            <Popover
                open={Boolean(anchor)}
                anchorEl={anchor}
                container={container}
                onKeyDown={(event) => {
                    // Escape dismisses this popover before the enclosing Focus dialog.
                    if (event.key === 'Escape') event.preventDefault();
                }}
                onClose={() => setAnchor(null)}
                anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
                transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                slotProps={{
                    paper: {
                        role: 'dialog',
                        'aria-labelledby': titleId,
                        sx: {
                            mb: 1,
                            transform: 'translateY(-6px)',
                            width: 320,
                            p: 2,
                            border: 1,
                            borderColor: 'divider',
                        },
                    },
                }}
            >
                <Stack spacing={1.5}>
                    <Stack
                        direction='row'
                        sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                    >
                        <Typography id={titleId} variant='subtitle1' sx={{ fontWeight: 600 }}>
                            {t('settings')}
                        </Typography>
                        <Button
                            size='small'
                            onClick={() => {
                                change(defaults);
                                width.reset();
                            }}
                        >
                            {t('reset')}
                        </Button>
                    </Stack>
                    <Choices
                        label={t('font')}
                        values={fonts}
                        selected={settings.font}
                        onSelect={(font) => change({ ...settings, font })}
                        name={(value) =>
                            ({
                                roboto: 'Roboto',
                                literata: 'Literata',
                                sourceSerif4: 'Source Serif 4',
                            })[value]
                        }
                        buttonSx={(value) => ({
                            // Size each button by its label so all three fit on a 320px screen.
                            flex: '1 1 auto',
                            width: 'auto',
                            px: 0.5,
                            whiteSpace: 'nowrap',
                            textTransform: 'none',
                            letterSpacing: 'normal',
                            fontFamily: fontFamilies[value],
                        })}
                    />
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
                            min={12}
                            max={32}
                            step={1}
                            value={size}
                            aria-labelledby={sizeLabelId}
                            getAriaValueText={(size) => t('sizeValue', { size })}
                            onChange={(_, size) => change({ ...settings, size })}
                            sx={{ mx: 1, width: 'calc(100% - 16px)' }}
                        />
                    </Stack>
                    <Choices
                        label={t('lineSpacing')}
                        values={spacing}
                        selected={settings.spacing}
                        onSelect={(spacing) => change({ ...settings, spacing })}
                        name={(value) => t(value)}
                    />
                    <Stack>
                        <Stack
                            direction='row'
                            sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}
                        >
                            <Typography id={widthLabelId} variant='subtitle2'>
                                {t('textWidth')}
                            </Typography>
                            <Typography
                                component='output'
                                variant='body2'
                                sx={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                                {width.position}
                            </Typography>
                        </Stack>
                        <Slider
                            min={0}
                            max={100}
                            step={1}
                            value={width.position}
                            aria-labelledby={widthLabelId}
                            onChange={(_, position) => width.change(position)}
                            sx={{ mx: 1, width: 'calc(100% - 16px)' }}
                        />
                    </Stack>
                    <Divider />
                    <Button
                        size='small'
                        variant='outlined'
                        startIcon={screen ? <CloseFullscreen /> : <Fullscreen />}
                        onClick={() => {
                            setAnchor(null);
                            toggle();
                        }}
                    >
                        {action}
                    </Button>
                </Stack>
            </Popover>
            {error && (
                <Typography
                    role='alert'
                    variant='caption'
                    color='error'
                    sx={{ alignSelf: 'center' }}
                >
                    {error}
                </Typography>
            )}
        </>
    );
}
