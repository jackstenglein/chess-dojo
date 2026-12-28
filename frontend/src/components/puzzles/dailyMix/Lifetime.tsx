import {
    DAILY_MIX_KINDS,
    DailyMixHistory,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { Box, Stack } from '@mui/material';
import { formatPercent, KIND_TEXT } from './dailyMixText';
import { headingSx, INK, numberSx, RUBRIC, vellumSx } from './oldWorld';

/** How strong the player has been over all their sets, on each kind of puzzle. */
export function Lifetime({ lifetime }: { lifetime: DailyMixHistory['lifetime'] }) {
    return (
        <Box
            component='section'
            aria-label='Lifetime'
            sx={{ ...vellumSx, px: { xs: 1.25, sm: 2 }, pt: 1.25, pb: 2 }}
        >
            <Stack
                direction='row'
                sx={{
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    pb: 0.75,
                    borderBottom: `4px double ${INK}`,
                }}
            >
                <Box component='h2' sx={headingSx}>
                    Lifetime
                </Box>
                <Box sx={{ fontSize: 'clamp(15px, 4.5vw, 18px)', fontStyle: 'italic' }}>
                    Performance rating
                </Box>
            </Stack>
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    mt: 2,
                    textAlign: 'center',
                    '& > :last-child': { borderLeft: '1px solid rgba(42, 28, 16, 0.3)' },
                }}
            >
                {DAILY_MIX_KINDS.map((kind) => {
                    const { rating, correct, total } = lifetime[kind];
                    return (
                        <Box key={kind}>
                            <Box sx={{ fontSize: 20, lineHeight: 1.2 }}>{KIND_TEXT[kind]}</Box>
                            <Box
                                sx={{
                                    ...numberSx,
                                    color: RUBRIC,
                                    fontSize: 'clamp(46px, 14vw, 60px)',
                                    lineHeight: 1.1,
                                }}
                            >
                                {rating ?? '–'}
                            </Box>
                            <Box sx={{ fontSize: 'clamp(15px, 4.5vw, 17px)', lineHeight: 1.3 }}>
                                {correct} of {total} · {formatPercent(lifetime[kind])}
                            </Box>
                        </Box>
                    );
                })}
            </Box>
        </Box>
    );
}
