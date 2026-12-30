import { useAuth } from '@/auth/Auth';
import {
    GlobalStyles,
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
import { CSSProperties, useEffect, useId } from 'react';
import { useLocalStorage } from 'usehooks-ts';
import { z } from 'zod';

export const MIN_TEXT_SIZE = 12;
export const MAX_TEXT_SIZE = 32;

const fonts = ['roboto', 'literata', 'sourceSerif4'] as const;
const spacings = ['compact', 'regular', 'loose'] as const;
// A missing field means the member has not chosen a value. Each mode then uses its own default.
const schema = z.object({
    font: z.enum(fonts).optional().catch(undefined),
    // The Book text size. With no saved size, use the viewport width.
    size: z.number().int().min(MIN_TEXT_SIZE).max(MAX_TEXT_SIZE).optional().catch(undefined),
    spacing: z.enum(spacings).optional().catch(undefined),
});
export type BookTextSettings = z.infer<typeof schema>;
export type ReaderTypography = Required<Pick<BookTextSettings, 'font' | 'spacing'>>;

const NO_CHOICES: BookTextSettings = {};
const deserialize = (stored: string) => schema.catch(NO_CHOICES).parse(JSON.parse(stored));

export function bookTypography({ font, spacing }: BookTextSettings): ReaderTypography {
    return { font: font ?? 'literata', spacing: spacing ?? 'regular' };
}

export function panelTypography({ font, spacing }: BookTextSettings): ReaderTypography {
    return { font: font ?? 'roboto', spacing: spacing ?? 'compact' };
}

const fontFamilies: Record<ReaderTypography['font'], string | undefined> = {
    roboto: undefined,
    literata: '"Reader Literata", serif',
    sourceSerif4: '"Reader Source Serif 4", serif',
};
const lineHeights: Record<ReaderTypography['spacing'], number> = {
    compact: 1.4,
    regular: 1.75,
    loose: 2.1,
};

const fontFaces = `
@font-face {
    font-family: "Reader Literata";
    src: url("/static/fonts/reader/literata.woff2") format("woff2");
    font-weight: 200 900;
    font-style: normal;
    font-display: swap;
}
@font-face {
    font-family: "Reader Source Serif 4";
    src: url("/static/fonts/reader/source-serif-4.woff2") format("woff2");
    font-weight: 200 900;
    font-style: normal;
    font-display: swap;
}
`;

/** Render this above the mode panels so the fonts stay loaded when the mode changes. */
export function ReaderFonts() {
    return <GlobalStyles styles={fontFaces} />;
}

/** Set the shared font and line spacing on an ancestor of the text. */
export function readerTypographyStyle({ font, spacing }: ReaderTypography) {
    return {
        // `initial` leaves the variable unset, so the text falls back to the theme font.
        '--reader-font': fontFamilies[font] ?? 'initial',
        '--reader-line-height': lineHeights[spacing],
    } as CSSProperties;
}

export function useAutomaticTextSize() {
    const tablet = useMediaQuery('(min-width:600px)');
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

/** A chosen font or line spacing applies to every Reader mode. The size applies only to Book. */
export function useBookSettings() {
    const { user } = useAuth();
    const username = user?.username;
    const key = `${LEGACY_SHARED_KEY}:${username ?? ''}`;
    const automaticSize = useAutomaticTextSize();
    // Migrate before useLocalStorage reads the account key.
    useEffect(() => {
        if (username) moveSharedSettingsToFirstAccount(key);
    }, [username, key]);
    const [settings, change] = useLocalStorage(key, NO_CHOICES, {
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

export function TypographyControls({
    typography,
    onChange,
    size,
    onSizeChange,
}: {
    typography: ReaderTypography;
    onChange: (change: Partial<ReaderTypography>) => void;
    size: number;
    onSizeChange: (size: number) => void;
}) {
    const t = useTranslations('study.bookView');
    const sizeLabelId = useId();
    return (
        <>
            <Choices
                label={t('font')}
                values={fonts}
                selected={typography.font}
                onSelect={(font) => onChange({ font })}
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
                    min={MIN_TEXT_SIZE}
                    max={MAX_TEXT_SIZE}
                    step={1}
                    value={size}
                    aria-labelledby={sizeLabelId}
                    getAriaValueText={(value) => t('sizeValue', { size: value })}
                    onChange={(_, value) => onSizeChange(value)}
                    sx={{ mx: 1, width: 'calc(100% - 16px)' }}
                />
            </Stack>
            <Choices
                label={t('lineSpacing')}
                values={spacings}
                selected={typography.spacing}
                onSelect={(spacing) => onChange({ spacing })}
                name={(value) => t(value)}
            />
        </>
    );
}
