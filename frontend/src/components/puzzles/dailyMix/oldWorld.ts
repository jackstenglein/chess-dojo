import { DailyMixLevel } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { Cinzel, EB_Garamond } from 'next/font/google';

/** Roman capitals, as cut in stone. */
const cinzel = Cinzel({ subsets: ['latin'], weight: ['700'], display: 'swap' });
/** The classic book face, from the 1500s. */
const garamond = EB_Garamond({
    subsets: ['latin'],
    weight: ['500', '700'],
    style: ['normal', 'italic'],
    display: 'swap',
});

/** The look of the front page: an old chess book. */
export const TITLE = cinzel.style.fontFamily;
export const BOOK = garamond.style.fontFamily;

export const INK = '#2a1c10';
/** The red for what matters. */
export const RUBRIC = '#96271a';
export const IVORY = '#f0e4c6';
export const GOLD = '#c79f55';

/** The pigment of each set. */
export const PIGMENT: Record<DailyMixLevel, string> = {
    easy: '#2f5a3c',
    medium: '#27497d',
    hard: '#8a2a20',
};

const svg = (body: string, size: number) =>
    `url("data:image/svg+xml,${encodeURIComponent(
        `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'>${body}</svg>`,
    )}")`;

const noise = (id: string, frequency: string, alpha: string) =>
    `<filter id='${id}' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='${frequency}' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.16  0 0 0 0 0.09  0 0 0 0 0.03  ${alpha}'/></filter><rect width='100%' height='100%' filter='url(#${id})'/>`;

/** The fibers and stains of a skin, or the brushwork of a painted panel. */
const GRAIN = svg(
    noise('a', '0.8', '0 0 0 0.4 -0.14') + noise('b', '0.006 0.01', '0 0 0 0.45 -0.16'),
    400,
);

export const vellumSx = {
    color: INK,
    backgroundColor: '#e2d2ab',
    backgroundImage: GRAIN,
    borderRadius: '2px',
    boxShadow: 'inset 0 0 18px rgba(90, 55, 15, 0.22)',
} as const;

export const paintSx = (level: DailyMixLevel) =>
    ({
        color: IVORY,
        backgroundColor: PIGMENT[level],
        backgroundImage: GRAIN,
        borderRadius: '2px',
    }) as const;

export const headingSx = {
    m: 0,
    fontFamily: TITLE,
    fontWeight: 700,
    fontSize: 23,
    lineHeight: 1.2,
} as const;

/** Scores and other numbers that matter. */
export const numberSx = {
    fontFamily: BOOK,
    fontWeight: 700,
    fontVariantNumeric: 'lining-nums tabular-nums',
} as const;

/** A thick and a thin line, as under the title of an old book. */
export const ruleSx = { borderBottom: '4px double', borderColor: GOLD } as const;
