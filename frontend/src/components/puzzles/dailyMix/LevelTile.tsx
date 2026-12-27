import { anton, barlowCondensed } from '@/components/landing/fonts';
import { Link } from '@/components/navigation/Link';
import { PawnIcon, QueenIcon, RookIcon } from '@/style/ChessIcons';
import {
    DAILY_MIX_SIZE,
    DailyMixLevel,
    DailyMixRecord,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { Box, ButtonBase, SvgIconProps } from '@mui/material';
import { ComponentType } from 'react';
import { formatTime, LEVEL_TEXT } from './dailyMixText';

/** The fonts of the front page, those of the ChessDojo landing page. */
export const DISPLAY = anton.style.fontFamily;
export const CONDENSED = barlowCondensed.style.fontFamily;

/** A heading of the front page. */
export const headingSx = {
    m: 0,
    fontFamily: DISPLAY,
    fontWeight: 400,
    fontSize: 22,
    lineHeight: 1.2,
    letterSpacing: '0.02em',
    textTransform: 'uppercase',
} as const;

/** The colors of each set: its top, its body and the edge it stands on. */
export const LEVEL_COLOR: Record<DailyMixLevel, { top: string; main: string; edge: string }> = {
    easy: { top: '#2f9e66', main: '#1b7547', edge: '#0f4a2c' },
    medium: { top: '#3f82ec', main: '#1f59bd', edge: '#123a80' },
    hard: { top: '#e2524a', main: '#b52a23', edge: '#741611' },
};

/** A glossy surface: lit from above, with a band of light across it. */
export const glossSx = (level: DailyMixLevel, edge = 5) => {
    const { top, main, edge: dark } = LEVEL_COLOR[level];
    return {
        color: '#fff',
        background: [
            'linear-gradient(115deg, transparent 52%, rgba(255,255,255,0.13) 52.3%, rgba(255,255,255,0.05) 72%, transparent 72.3%)',
            `linear-gradient(180deg, ${top}, ${main} 75%)`,
        ].join(','),
        boxShadow: `inset 0 1.5px 0 rgba(255,255,255,0.4), inset 0 -${edge}px 0 ${dark}`,
    };
};

const LEVEL_ICON: Record<DailyMixLevel, ComponentType<SvgIconProps>> = {
    easy: PawnIcon,
    medium: RookIcon,
    hard: QueenIcon,
};

export const isDone = (record?: DailyMixRecord) => record?.answered === DAILY_MIX_SIZE;

/**
 * A set of today as a glossy square, with the score and time once it is finished.
 * @param href Where the set is played. Without it the set can't be played yet.
 */
export function LevelTile({
    level,
    record,
    href,
}: {
    level: DailyMixLevel;
    record?: DailyMixRecord;
    href?: string;
}) {
    const { name, range } = LEVEL_TEXT[level];
    const Icon = LEVEL_ICON[level];
    const done = isDone(record);
    const button = {
        ...glossSx(level),
        borderRadius: '10px',
        opacity: href ? 1 : 0.5,
        fontFamily: CONDENSED,
        fontWeight: 600,
        fontVariantNumeric: 'tabular-nums',
        textShadow: '0 1px 1px rgba(0,0,0,0.25)',
        '& svg': { filter: 'drop-shadow(0 2px 0 rgba(0,0,0,0.22))' },
        transition: 'transform 100ms, filter 100ms',
        '@media (hover: hover)': { '&:hover': { filter: 'brightness(1.1)' } },
        '&:active': { transform: 'translateY(2px)' },
        '&.Mui-focusVisible': { outline: '3px solid', outlineOffset: 2 },
    } as const;
    const target = href ? { component: Link, href } : { component: 'div', disabled: true };
    const title = { ...headingSx, lineHeight: 1.15 };

    return (
        <Box sx={{ containerType: 'inline-size' }}>
            <ButtonBase
                {...target}
                sx={{
                    ...button,
                    width: 1,
                    aspectRatio: '1',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    pb: '4cqw',
                }}
            >
                {done && record ? (
                    <Box sx={{ ...title, fontSize: '36cqw', lineHeight: '46cqw' }}>
                        {record.correct}/{DAILY_MIX_SIZE}
                    </Box>
                ) : (
                    <Icon sx={{ width: '38cqw', height: '38cqw', my: '4cqw' }} />
                )}
                <Box component='h2' sx={{ ...title, fontSize: '20cqw' }}>
                    {name}
                </Box>
                <Box sx={{ fontSize: 'max(13px, 12.5cqw)', lineHeight: 1.2 }}>
                    {!record
                        ? range
                        : done
                          ? formatTime(record.ms)
                          : `${record.answered}/${DAILY_MIX_SIZE}`}
                </Box>
            </ButtonBase>
        </Box>
    );
}
