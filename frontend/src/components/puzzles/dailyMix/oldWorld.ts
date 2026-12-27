import { DailyMixLevel } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { Grenze_Gotisch, IM_Fell_English } from 'next/font/google';

const grenze = Grenze_Gotisch({ subsets: ['latin'], weight: ['600'], display: 'swap' });
/** Cast from type of the 1600s, uneven edges and all. */
const fell = IM_Fell_English({
    subsets: ['latin'],
    weight: '400',
    style: ['normal', 'italic'],
    display: 'swap',
});

/** The look of the front page: a tournament roll from the age of the Lewis chessmen. */
export const BLACKLETTER = grenze.style.fontFamily;
export const FELL = fell.style.fontFamily;

export const INK = '#2a1c10';
/** The red in which scribes set what matters. */
export const RUBRIC = '#96271a';
export const IVORY = '#f0e4c6';
export const GOLD = '#c79f55';

/** The pigment of each set, and a darker mix of it for shadows. */
export const PIGMENT: Record<DailyMixLevel, { field: string; shade: string }> = {
    easy: { field: '#2f5a3c', shade: '#173220' },
    medium: { field: '#27497d', shade: '#122645' },
    hard: { field: '#8a2a20', shade: '#4a120c' },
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
        backgroundColor: PIGMENT[level].field,
        backgroundImage: GRAIN,
        borderRadius: '2px',
    }) as const;

export const headingSx = {
    m: 0,
    fontFamily: BLACKLETTER,
    fontWeight: 600,
    fontSize: 28,
    lineHeight: 1.1,
} as const;

/** A thick and a thin line, as under the title of an old book. */
export const ruleSx = { borderBottom: '4px double', borderColor: GOLD } as const;
