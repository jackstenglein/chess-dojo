import { DailyMixLevel } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { GOLD } from './oldWorld';

/** The pieces of the Dojo's standard board. */
const PIECE: Record<DailyMixLevel, string> = { easy: 'wP', medium: 'wR', hard: 'wQ' };

/** One quarter of the frame's corner knot, turned for the other corners. */
const CORNER = 'M4 17 V9 C4 6 6 4 9 4 H17 M4 12 C9 12 12 9 12 4 M8 8 L11.5 11.5';

/** A painted panel: a gold frame knotted at the corners and, if shown, the set's chess piece. */
export function PanelArt({ level, piece }: { level: DailyMixLevel; piece: boolean }) {
    return (
        <svg
            viewBox='0 0 100 100'
            aria-hidden
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
        >
            <g fill='none' stroke={GOLD} strokeLinecap='round' strokeLinejoin='round'>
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
                <image
                    href={`/static/board/pieces/standard/${PIECE[level]}.webp`}
                    x='26'
                    y='9'
                    width='48'
                    height='48'
                />
            )}
        </svg>
    );
}
