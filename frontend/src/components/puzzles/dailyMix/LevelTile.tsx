import { Link } from '@/components/navigation/Link';
import {
    DAILY_MIX_SIZE,
    DailyMixLevel,
    DailyMixRecord,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { Box, ButtonBase } from '@mui/material';
import { formatTime, LEVEL_TEXT } from './dailyMixText';
import { BOOK, headingSx, numberSx, paintSx } from './oldWorld';
import { PANEL_HEIGHT, PanelArt } from './PanelArt';

export const isDone = (record?: DailyMixRecord) => record?.answered === DAILY_MIX_SIZE;

/**
 * A set of today as a painted card, with the score and time once it is finished.
 * @param href Where the set is played, if it can be played from here.
 * @param dim Whether it looks out of reach, as before its day has come.
 */
export function LevelTile({
    level,
    record,
    href,
    dim = !href,
}: {
    level: DailyMixLevel;
    record?: DailyMixRecord;
    href?: string;
    dim?: boolean;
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
                    aspectRatio: { xs: `100 / ${PANEL_HEIGHT.xs}`, sm: `100 / ${PANEL_HEIGHT.sm}` },
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    pb: { xs: '9cqw', sm: '8cqw' },
                    opacity: dim ? 0.5 : 1,
                    '@media (hover: hover)': { '&:hover': { filter: 'brightness(1.15)' } },
                    '&:active': { transform: 'translateY(1px)' },
                    '&.Mui-focusVisible': { outline: '3px solid', outlineOffset: 2 },
                }}
            >
                <PanelArt level={level} piece={!done} />
                {done && record && (
                    <Box
                        sx={{
                            ...numberSx,
                            fontSize: { xs: '44cqw', sm: '42cqw' },
                            lineHeight: '46cqw',
                            my: { xs: 'auto', sm: 0 },
                            pt: { xs: '8cqw', sm: 0 },
                        }}
                    >
                        {record.correct}/{DAILY_MIX_SIZE}
                    </Box>
                )}
                <Box
                    component='h2'
                    sx={{
                        ...headingSx,
                        fontSize: { xs: '17cqw', sm: '15.5cqw' },
                        lineHeight: 1.15,
                    }}
                >
                    {name}
                </Box>
                <Box
                    sx={{
                        fontFamily: BOOK,
                        fontWeight: 500,
                        fontVariantNumeric: 'lining-nums',
                        fontSize: { xs: '13cqw', sm: '11.5cqw' },
                        lineHeight: 1.05,
                    }}
                >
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
