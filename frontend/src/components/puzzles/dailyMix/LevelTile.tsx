import { Link } from '@/components/navigation/Link';
import {
    DAILY_MIX_SIZE,
    DailyMixLevel,
    DailyMixRecord,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { Box, ButtonBase } from '@mui/material';
import { formatTime, LEVEL_TEXT } from './dailyMixText';
import { FELL, headingSx, paintSx } from './oldWorld';
import { PanelArt } from './PanelArt';

export const isDone = (record?: DailyMixRecord) => record?.answered === DAILY_MIX_SIZE;

/**
 * A set of today as a painted square, with the score and time once it is finished.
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
    const done = isDone(record);
    return (
        <Box sx={{ containerType: 'inline-size' }}>
            <ButtonBase
                {...(href ? { component: Link, href } : { component: 'div', disabled: true })}
                sx={{
                    ...paintSx(level),
                    position: 'relative',
                    width: 1,
                    aspectRatio: '1',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    pb: '8cqw',
                    opacity: href ? 1 : 0.5,
                    '@media (hover: hover)': { '&:hover': { filter: 'brightness(1.15)' } },
                    '&:active': { transform: 'translateY(1px)' },
                    '&.Mui-focusVisible': { outline: '3px solid', outlineOffset: 2 },
                }}
            >
                <PanelArt level={level} piece={!done} />
                {done && record && (
                    <Box sx={{ ...headingSx, fontSize: '46cqw', lineHeight: '50cqw' }}>
                        {record.correct}/{DAILY_MIX_SIZE}
                    </Box>
                )}
                <Box component='h2' sx={{ ...headingSx, fontSize: '20cqw', lineHeight: 0.95 }}>
                    {name}
                </Box>
                <Box sx={{ fontFamily: FELL, fontSize: 'max(13px, 11.5cqw)', lineHeight: 1.05 }}>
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
