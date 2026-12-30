import type { Theme } from '@mui/material';
import type { CSSProperties } from 'react';

export const CoordinateSizeKey = 'coordinateSize';

export enum CoordinateSize {
    Standard = 'STANDARD',
    Large = 'LARGE',
}

export const PgnTextFontSizeKey = 'pgnTextFontSize';

export enum PgnTextFontSize {
    Small = 'SMALL',
    Standard = 'STANDARD',
    Large = 'LARGE',
    ExtraLarge = 'EXTRA_LARGE',
}

const pgnTextFontScales: Record<PgnTextFontSize, number> = {
    [PgnTextFontSize.Small]: 0.875,
    [PgnTextFontSize.Standard]: 1,
    [PgnTextFontSize.Large]: 1.125,
    [PgnTextFontSize.ExtraLarge]: 1.25,
};

interface PgnTextFontSx {
    '--pgn-text-font-scale': number;
}

/**
 * Returns a CSS var that scales every font size in the PGN text, to be spread
 * into the sx prop of the PGN text container.
 * @param size The font size setting to get the CSS var for.
 */
export function getPgnTextFontSx(size: PgnTextFontSize): PgnTextFontSx {
    return { '--pgn-text-font-scale': pgnTextFontScales[size] };
}

/**
 * Scales the given rem length with the viewer's PGN text font size setting.
 * Outside the PGN text container the var is unset, so the length is unscaled.
 * @param rem The unscaled length in rem.
 */
export function scalePgnRem(rem: number): string {
    return `calc(${rem}rem * var(--pgn-text-font-scale, 1))`;
}

/** Inline comments default to a smaller font than moves. */
export const inlineCommentFontSize = `var(--pgn-inline-comment-font-size, ${scalePgnRem(0.75)})`;

/** The Reader sets its font on an ancestor. On other boards the text keeps the theme font. */
export function readerFontFamily(theme: Theme): string {
    return `var(--reader-font, ${theme.typography.fontFamily ?? 'inherit'})`;
}

/** Outside the Reader, comments use the given line height. */
export function commentLineHeight(lineHeight: number | 'inherit'): string {
    return `var(--reader-line-height, ${lineHeight})`;
}

/**
 * Overrides the viewer setting so moves and comments share one font size.
 * Headings and move numbers scale with the moves.
 * @param size The text size in px, at the default browser font size.
 */
export function getPgnTextSizeStyle(size: number) {
    return {
        // Moves and the game comment are 0.875rem (14px) at scale 1.
        '--pgn-text-font-scale': size / 14,
        '--pgn-inline-comment-font-size': `${size / 16}rem`,
    } as CSSProperties;
}
