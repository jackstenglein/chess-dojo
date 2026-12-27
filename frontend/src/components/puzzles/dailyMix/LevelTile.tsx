import { Link } from '@/components/navigation/Link';
import { PawnIcon, QueenIcon, RookIcon } from '@/style/ChessIcons';
import {
    DAILY_MIX_INCREMENT_MS,
    DAILY_MIX_LIMIT_MS,
    DAILY_MIX_SIZE,
    DailyMixLevel,
    DailyMixRecord,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { PlayArrowRounded } from '@mui/icons-material';
import { Box, ButtonBase, Stack, SvgIconProps, Typography } from '@mui/material';
import { ComponentType } from 'react';
import { formatTime, LEVEL_TEXT } from './dailyMixText';

/** The color of each set. White text is readable on all of them. */
export const LEVEL_COLOR: Record<DailyMixLevel, string> = {
    easy: '#1f7d4f',
    medium: '#2463c9',
    hard: '#c4352d',
};

const LEVEL_ICON: Record<DailyMixLevel, ComponentType<SvgIconProps>> = {
    easy: PawnIcon,
    medium: RookIcon,
    hard: QueenIcon,
};

/** The clock of a set the way chess players write it, minutes+seconds: 10+30. */
const CLOCK = `${DAILY_MIX_LIMIT_MS / 60_000}+${DAILY_MIX_INCREMENT_MS / 1000}`;

/**
 * The height of a tile: a share of the screen below the navbar and its banners, so that the
 * leaderboard under the three tiles starts on the first screen of any phone.
 */
const HEIGHT = 'clamp(60px, calc((100svh - var(--navbar-height)) * 0.155), 128px)';

export const isDone = (record?: DailyMixRecord) => record?.answered === DAILY_MIX_SIZE;

/**
 * A set of today as a big colored box, with the score and time once it is finished.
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
    return (
        <ButtonBase
            {...(href ? { component: Link, href } : { component: 'div', disabled: true })}
            sx={{
                '--tile': HEIGHT,
                width: 1,
                height: 'var(--tile)',
                pl: 'calc(var(--tile) * 0.2)',
                pr: 'calc(var(--tile) * 0.22)',
                gap: 'calc(var(--tile) * 0.16)',
                justifyContent: 'flex-start',
                textAlign: 'left',
                borderRadius: '12px',
                bgcolor: LEVEL_COLOR[level],
                color: '#fff',
                opacity: href ? 1 : 0.5,
                fontVariantNumeric: 'tabular-nums',
                transition: 'filter 120ms',
                '@media (hover: hover)': { '&:hover': { filter: 'brightness(1.12)' } },
                '&.Mui-focusVisible': { outline: '3px solid', outlineOffset: 2 },
            }}
        >
            <Icon sx={{ width: 'calc(var(--tile) * 0.56)', height: 'calc(var(--tile) * 0.56)' }} />
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                <Typography
                    component='h2'
                    sx={{
                        fontSize: 'calc(var(--tile) * 0.12 + 14px)',
                        fontWeight: 800,
                        lineHeight: 1.15,
                    }}
                >
                    {name}
                </Typography>
                <Typography
                    noWrap
                    sx={{ fontSize: 'calc(var(--tile) * 0.04 + 11px)', lineHeight: 1.4 }}
                >
                    {range} · {CLOCK}
                </Typography>
            </Box>
            {done && record && (
                <Stack sx={{ alignItems: 'flex-end' }}>
                    <Typography
                        component='span'
                        sx={{
                            fontSize: 'calc(var(--tile) * 0.16 + 14px)',
                            fontWeight: 800,
                            lineHeight: 1.1,
                        }}
                    >
                        {record.correct}/{DAILY_MIX_SIZE}
                    </Typography>
                    <Typography
                        component='span'
                        sx={{ fontSize: 'calc(var(--tile) * 0.04 + 11px)', lineHeight: 1.4 }}
                    >
                        {formatTime(record.ms)}
                    </Typography>
                </Stack>
            )}
            {record && !done && (
                <Typography
                    component='span'
                    sx={{ fontSize: 'calc(var(--tile) * 0.06 + 12px)', fontWeight: 800 }}
                >
                    {record.answered}/{DAILY_MIX_SIZE}
                </Typography>
            )}
            {href && !done && (
                <PlayArrowRounded
                    titleAccess={record ? 'Continue' : 'Play'}
                    sx={{
                        fontSize: 'calc(var(--tile) * 0.2 + 26px)',
                        // The icon has empty space around it.
                        mr: '-10px',
                        ml: record && 'calc(var(--tile) * -0.16)',
                    }}
                />
            )}
        </ButtonBase>
    );
}
