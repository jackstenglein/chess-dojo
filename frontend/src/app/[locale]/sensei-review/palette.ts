/**
 * The page's colours, each with one job. SenseiReviewPage sets them on the root as CSS
 * variables (`paletteVars`), so stylesheets read `var(--team-lasker)` and never a hex value.
 * DESIGN.md (the .scratch copy) gives the role of every colour.
 *
 * - Ground: one black under every section. The raised neutrals are for cards, panels and the
 *   display only, never for a whole section.
 * - Action: orange, for the main buttons and the H1's key phrase. Nothing else fills with it.
 * - Kinds: sensei review, peer review, workshop and Core. The first three are the calls in a
 *   week; Core is the plan both offers include. They agree with /class.
 * - Teams: one colour per review team, for team cards and the calendar.
 *
 * Kind and team colours are saturated but not neon, and they appear as small surfaces: a dot,
 * a chip, a tick, a rule, an icon, a 1px edge, light on hover. Never as a block. One view codes
 * one thing by colour: where teams are coloured (the calendar), kinds are named in text.
 */
import { CSSProperties } from 'react';
import { CORE_OFFER, GAME_REVIEW_OFFER, WORKSHOPS_OFFER } from '../class/content';
import { ORANGE } from '../class/sections/shared';
import { TeamName } from './content/shared';

/** The ground and the neutral surfaces on it. No blue tint. */
export const GROUND = {
    /** Every section. */
    ink: '#000000',
    /** Cards, panels, the display's bezel, the sticky bar. */
    raised: '#151515',
    /** A surface on a raised surface, or a raised surface under the pointer. */
    raised2: '#1E1E1E',
} as const;

/** The one action colour. */
export const ACTION = ORANGE;

/**
 * Mixes a colour towards white. /class's accents are made for its own ink, so they are lifted
 * a little here to sit level on black.
 */
export function lighten(hex: string, amount: number) {
    const channel = (offset: number) => {
        const value = parseInt(hex.slice(offset, offset + 2), 16);
        return Math.round(value + (255 - value) * amount)
            .toString(16)
            .padStart(2, '0');
    };
    return `#${channel(1)}${channel(3)}${channel(5)}`.toUpperCase();
}

const ON_BLACK = 0.12;

/** The kinds of call (and Core), each with the colour /class gives the same thing. */
export const KIND = {
    /** /class's Game & Profile Review accent. */
    sensei: lighten(GAME_REVIEW_OFFER.accent, ON_BLACK),
    /** No /class equivalent: an orchid, clear of the blues, the green and the orange. */
    peer: '#E19AE5',
    /** /class's Workshops accent. */
    workshop: lighten(WORKSHOPS_OFFER.accent, ON_BLACK),
    /** /class's Core accent. */
    core: lighten(CORE_OFFER.accent, ON_BLACK),
} as const;

export type Kind = keyof typeof KIND;

/**
 * The six review teams, lowest band first. One lightness and chroma (OKLCH 0.78 / 0.13), the
 * hue turning from teal to rose as the rating rises, then gold for the top band. The orange
 * hue is left to the action colour.
 */
export const TEAM: Record<TeamName, string> = {
    Morphy: '#21D1CA',
    Anderssen: '#4BC6FA',
    Steinitz: '#9FB0FF',
    Lasker: '#D19FF5',
    Capablanca: '#FA93B7',
    Alekhine: '#D1B64A',
};

const varName = (name: string) => name.toLowerCase();

/** `var(--team-morphy)` and so on, for inline styles. */
export const teamVar = (team: TeamName) => `var(--team-${varName(team)})`;
export const kindVar = (kind: Kind) => `var(--kind-${kind})`;

/**
 * Sets `--accent` for the colour primitives in page.module.css (`s.dot`, `s.chip`, `s.edge`):
 * `<span className={s.chip} style={accent(kindVar('peer'))}>`.
 */
export const accent = (color: string) => ({ '--accent': color }) as CSSProperties;

/**
 * The colours as CSS custom properties, set once on the page root next to the motion tokens.
 * `--ink` and `--raised` keep their names, so every stylesheet built so far follows the new
 * ground without an edit.
 */
export const paletteVars: Record<string, string> = {
    '--ink': GROUND.ink,
    '--raised': GROUND.raised,
    '--raised-2': GROUND.raised2,
    '--orange': ACTION,
    '--action': ACTION,
    ...Object.fromEntries(Object.entries(KIND).map(([kind, hex]) => [`--kind-${kind}`, hex])),
    ...Object.fromEntries(
        Object.entries(TEAM).map(([team, hex]) => [`--team-${varName(team)}`, hex]),
    ),
};

/** WCAG relative luminance of a #RRGGBB colour. */
function luminance(hex: string) {
    const [r, g, b] = [1, 3, 5].map((offset) => {
        const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two #RRGGBB colours. */
export function contrast(a: string, b: string) {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
}
