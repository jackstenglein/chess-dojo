import { DailyMixLevel } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { ReactNode } from 'react';
import { GOLD, IVORY, PIGMENT } from './oldWorld';

/** The outline of each piece and the lines cut into it, on a field of 100 by 100. */
const PIECES: Record<DailyMixLevel, { outline: string; cuts: ReactNode }> = {
    // A foot soldier's helmeted pawn.
    easy: {
        outline:
            'M50 11 C57 11 61.5 16 61.5 22 C61.5 26 59.5 29 57 31 L60.5 32.5 L60.5 35.5 L55.5 36.5 C55.5 43 58 48 62 51 L64 52.5 L64 55 L66 56.5 L66 61 L34 61 L34 56.5 L36 55 L36 52.5 L38 51 C42 48 44.5 43 44.5 36.5 L39.5 35.5 L39.5 32.5 L43 31 C40.5 29 38.5 26 38.5 22 C38.5 16 43 11 50 11 Z',
        cuts: (
            <>
                <path d='M43 31.5 H57 M44.5 36.5 H55.5 M36.5 52.5 H63.5 M35 56.5 H65' />
                <path d='M42 19 C44 15.5 46.5 14 49 13.8' />
            </>
        ),
    },
    // A keep of dressed stone.
    medium: {
        outline:
            'M35 12 H41 V17 H46.5 V11.5 H53.5 V17 H59 V12 H65 V23.5 L60.5 28 L62.5 50 L66 53 V56 L68 57.5 V61 H32 V57.5 L34 56 V53 L37.5 50 L39.5 28 L35 23.5 Z',
        cuts: (
            <>
                <path d='M35.5 21 H64.5 M39.5 28 H60.5 M37.5 50 H62.5 M34 56 H66' />
                <path d='M39 34 H45 M44 34 V39 M38.5 39 H47 M55 34 H61 M56 34 V30 M54 44 H62 M57 44 V39 M57 39 H61.5 M38 44.5 H46 M42 44.5 V50 M59 44 V50' />
                <path
                    d='M46.5 50 V42 C46.5 38 53.5 38 53.5 42 V50 Z M50 39 V50 M46.5 44.5 H53.5'
                    fill='currentColor'
                    fillOpacity='0.55'
                />
            </>
        ),
    },
    // A queen under a jeweled crown.
    hard: {
        outline:
            'M50 8 C52 8 53.2 9.5 53.2 11 C53.2 12.5 52.3 13.5 51.3 14 L55 23 L61 15.5 C60 14 60.7 11.8 62.7 11.5 C64.7 11.2 66 13 65.5 14.7 C65.2 15.8 64.2 16.5 63.2 16.5 L61.5 26 L70 21 C69.5 19 71 17.5 72.7 17.7 C74.5 18 75.2 20 74.3 21.4 C73.7 22.4 72.5 22.7 71.5 22.3 L63 37 L60 40 C60 45 62 49 65 51.5 V54.5 L68 57 V61 H32 V57 L35 54.5 V51.5 C38 49 40 45 40 40 L37 37 L28.5 22.3 C27.5 22.7 26.3 22.4 25.7 21.4 C24.8 20 25.5 18 27.3 17.7 C29 17.5 30.5 19 30 21 L38.5 26 L36.8 16.5 C35.8 16.5 34.8 15.8 34.5 14.7 C34 13 35.3 11.2 37.3 11.5 C39.3 11.8 40 14 39 15.5 L45 23 L48.7 14 C47.7 13.5 46.8 12.5 46.8 11 C46.8 9.5 48 8 50 8 Z',
        cuts: (
            <>
                <path d='M37 37 C45 34.5 55 34.5 63 37 M40 40.5 C46 38.8 54 38.8 60 40.5 M35 51.5 H65 M33 57 H67' />
                <path d='M50 27.5 L52.5 30.5 L50 33.5 L47.5 30.5 Z M41 29 L43 31.5 L41.5 34 L39.5 31.5 Z M59 29 L60.5 31.5 L58.5 34 L57 31.5 Z' />
            </>
        ),
    },
};

/** Where the engraver shades a piece: strokes that follow its right side. */
const HATCHING = Array.from({ length: 17 }, (_, i) => {
    const y = 10 + i * 3.1;
    return `M${54 + (i % 3)} ${y + 3.5} L76 ${y - 3}`;
}).join(' ');

/** One quarter of the frame's corner knot, turned for the other corners. */
const CORNER = 'M4 17 V9 C4 6 6 4 9 4 H17 M4 12 C9 12 12 9 12 4 M8 8 L11.5 11.5';

/** A painted panel: a gold frame knotted at the corners and, if shown, the set's chess piece. */
export function PanelArt({ level, piece }: { level: DailyMixLevel; piece: boolean }) {
    const { shade } = PIGMENT[level];
    const { outline, cuts } = PIECES[level];
    const id = `daily-mix-${level}`;
    return (
        <svg
            viewBox='0 0 100 100'
            aria-hidden
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
        >
            <defs>
                {/* No line is quite straight, as if drawn by hand. */}
                <filter id={`${id}-hand`} x='-5%' y='-5%' width='110%' height='110%'>
                    <feTurbulence type='fractalNoise' baseFrequency='0.035' numOctaves='2' />
                    <feDisplacementMap in='SourceGraphic' scale='1.8' />
                </filter>
                <clipPath id={`${id}-clip`}>
                    <path d={outline} />
                </clipPath>
            </defs>
            <g strokeLinecap='round' strokeLinejoin='round'>
                <g fill='none' stroke={GOLD}>
                    <rect x='1.5' y='1.5' width='97' height='97' strokeWidth='1.6' />
                    <path d='M17 4 H83 M17 96 H83 M4 17 V83 M96 17 V83' strokeWidth='0.7' />
                    {[0, 90, 180, 270].map((turn) => (
                        <path
                            key={turn}
                            d={CORNER}
                            strokeWidth='1.1'
                            transform={`rotate(${turn} 50 50)`}
                        />
                    ))}
                </g>
                {piece && (
                    <g filter={`url(#${id}-hand)`} color={shade} stroke={shade}>
                        <path
                            d={outline}
                            fill={IVORY}
                            strokeWidth='2.2'
                            style={{ paintOrder: 'stroke' }}
                        />
                        <g clipPath={`url(#${id}-clip)`} fill='none' strokeWidth='0.9'>
                            <path d={HATCHING} strokeWidth='0.8' />
                            {cuts}
                        </g>
                    </g>
                )}
            </g>
        </svg>
    );
}
