import { anton, barlow, barlowCondensed } from '@/components/landing/fonts';
import { DOJO } from './tokens';

export const DISPLAY_FAMILY = `${anton.style.fontFamily}, "Arial Narrow", Impact, sans-serif`;
export const CONDENSED_FAMILY = `${barlowCondensed.style.fontFamily}, "Arial Narrow", sans-serif`;
export const BODY_FAMILY = `${barlow.style.fontFamily}, "Segoe UI", Arial, sans-serif`;

/** Anton has one weight. */
export const displaySx = {
    m: 0,
    fontFamily: DISPLAY_FAMILY,
    fontWeight: 400,
    lineHeight: 1.08,
    textWrap: 'balance',
    overflowWrap: 'anywhere',
} as const;

export const condensedSx = {
    m: 0,
    fontFamily: CONDENSED_FAMILY,
    fontWeight: 600,
    lineHeight: 1.15,
} as const;

export const bodySx = {
    m: 0,
    fontFamily: BODY_FAMILY,
    fontWeight: 400,
    lineHeight: 1.45,
    color: DOJO.muted,
    textWrap: 'pretty',
} as const;

const buttonSx = {
    minHeight: 44,
    px: 1.75,
    borderRadius: '4px',
    fontFamily: CONDENSED_FAMILY,
    fontWeight: 600,
    fontSize: '1.125rem',
    lineHeight: 1.3,
    letterSpacing: '0.03em',
    textTransform: 'uppercase',
    boxShadow: 'none',
    transition:
        'background-color 200ms ease-out, border-color 200ms ease-out, color 200ms ease-out',
    '&:focus-visible': { outline: `2px solid ${DOJO.orange}`, outlineOffset: '3px' },
    '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
} as const;

/** The one main button of a screen. */
export const mainButtonSx = {
    ...buttonSx,
    minHeight: 52,
    px: 4,
    bgcolor: DOJO.orange,
    color: DOJO.onOrange,
    '&:hover': { bgcolor: DOJO.orangeHover, boxShadow: 'none' },
    '&.Mui-disabled': { bgcolor: DOJO.orange, color: DOJO.onOrange, opacity: 0.45 },
} as const;

export const lineButtonSx = {
    ...buttonSx,
    border: `1px solid ${DOJO.outline}`,
    color: DOJO.white,
    '&:hover': { borderColor: DOJO.white, bgcolor: 'rgba(255, 255, 255, 0.06)' },
} as const;

export const textButtonSx = {
    ...buttonSx,
    px: 1,
    minWidth: 44,
    color: DOJO.muted,
    '&:hover': { color: DOJO.white, bgcolor: 'transparent' },
} as const;

/** A choice between two: the picked one has a white border. */
export function choiceButtonSx(picked: boolean) {
    return {
        ...lineButtonSx,
        flex: 1,
        borderColor: picked ? DOJO.white : DOJO.hairline,
        color: picked ? DOJO.white : DOJO.muted,
    } as const;
}

/** Capitals of Anton run about half as wide as they are high. Letters outside Latin run square. */
export function displayWidth(text: string): number {
    return Array.from(text).reduce((sum, char) => sum + (char < '\u0250' ? 0.5 : 1.02), 0);
}

/**
 * A size in `cqw` at which `text` stays inside `room`, also in `cqw`, and never over `most`.
 * With `wraps`, only the longest word has to fit.
 */
export function fitDisplay(text: string, most: number, room = 87, wraps = false): string {
    const parts = wraps ? text.split(/\s+/) : [text];
    const widest = Math.max(1, ...parts.map(displayWidth));
    return `${Math.min(most, room / widest).toFixed(2)}cqw`;
}
