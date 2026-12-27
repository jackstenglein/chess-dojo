import { DailyMixLevel } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { Box } from '@mui/material';
import { GOLD } from './oldWorld';

/** The pieces of the Dojo's standard board. */
const PIECE: Record<DailyMixLevel, string> = { easy: 'wP', medium: 'wR', hard: 'wQ' };

/** One quarter of the frame's corner knot, turned for the other corners. */
const CORNER = 'M4 17 V9 C4 6 6 4 9 4 H17 M4 12 C9 12 12 9 12 4 M8 8 L11.5 11.5';

/** The height of a panel, if its width is 100. On phones, panels are a bit taller than wide. */
export const PANEL_HEIGHT = { xs: 120, sm: 100 };

/** A painted panel: a gold frame knotted at the corners and, if shown, the set's chess piece. */
export function PanelArt({ level, piece }: { level: DailyMixLevel; piece: boolean }) {
    return (['xs', 'sm'] as const).map((size) => {
        const height = PANEL_HEIGHT[size];
        const pieceSize = size === 'xs' ? 58 : 48;
        return (
            <Box
                key={size}
                component='svg'
                viewBox={`0 0 100 ${height}`}
                aria-hidden
                sx={{
                    position: 'absolute',
                    inset: 0,
                    width: 1,
                    height: 1,
                    display: size === 'xs' ? { sm: 'none' } : { xs: 'none', sm: 'block' },
                }}
            >
                <g fill='none' stroke={GOLD} strokeLinecap='round' strokeLinejoin='round'>
                    <rect x='1.5' y='1.5' width='97' height={height - 3} strokeWidth='1.6' />
                    <path
                        d={`M17 4 H83 M17 ${height - 4} H83 M4 17 V${height - 17} M96 17 V${height - 17}`}
                        strokeWidth='0.7'
                    />
                    {['', 'translate(100 0) scale(-1 1)'].map((side) =>
                        ['', `translate(0 ${height}) scale(1 -1)`].map((end) => (
                            <path
                                key={side + end}
                                d={CORNER}
                                strokeWidth='1.1'
                                transform={`${side} ${end}`}
                            />
                        )),
                    )}
                </g>
                {piece && (
                    <image
                        href={`/static/board/pieces/standard/${PIECE[level]}.webp`}
                        x={(100 - pieceSize) / 2}
                        y={size === 'xs' ? 12 : 9}
                        width={pieceSize}
                        height={pieceSize}
                    />
                )}
            </Box>
        );
    });
}
