import { Box, Button, Stack, Typography } from '@mui/material';
import { Body, Condensed, HAIRLINE, MUTED, ORANGE } from '../../class/sections/shared';
import { TopGround } from '../../rush/sections/Hero';
import { bodyFontSx, Display, primaryButtonSx, TOP_ACTION_ID } from '../../rush/sections/parts';
import { StaticBoard } from '../../rush/sections/RushBoard';
import { AREAS } from '../assessment/model';
import { AREA_LABELS, HERO } from '../content';

/**
 * A tactical-theme puzzle from the test's pack (kVF6T, rated 705), after Black's
 * 22...Qg6. White wins the queen with the fork 23.Ne7+ Kh8 24.Nxg6+.
 */
const HERO_FEN = 'r1b3k1/6pp/p1n3q1/1pBNn3/1P6/8/P1P3PP/R2Q2K1 w - - 3 23';

/** What a visitor sees before taking the test. */
export function Hero({ onStart, loadFailed }: { onStart: () => void; loadFailed: boolean }) {
    return (
        <TopGround>
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 26rem)' },
                    columnGap: 8,
                    rowGap: 5,
                    alignItems: 'center',
                    mt: { xs: 2.5, md: 7 },
                }}
            >
                <Box>
                    <Condensed
                        sx={{
                            mb: 1.25,
                            color: ORANGE,
                            fontSize: { xs: '1.05rem', md: '1.25rem' },
                            letterSpacing: '0.04em',
                            textTransform: 'uppercase',
                        }}
                    >
                        {HERO.eyebrow}
                    </Condensed>
                    <Display>{HERO.headline}</Display>
                    <Body
                        sx={{
                            mt: 2,
                            color: 'common.white',
                            fontSize: { xs: '1.125rem', md: '1.3rem' },
                            maxWidth: '36rem',
                        }}
                    >
                        {HERO.sub}
                    </Body>
                    <Typography
                        sx={{
                            ...bodyFontSx,
                            mt: 2.5,
                            py: 1.25,
                            px: 2,
                            maxWidth: '36rem',
                            borderRadius: 2,
                            border: '1px solid rgba(247, 148, 31, 0.45)',
                            bgcolor: 'rgba(247, 148, 31, 0.08)',
                            fontSize: { xs: '1rem', md: '1.1rem' },
                        }}
                    >
                        {HERO.reward.before}
                        <strong>{HERO.reward.guide}</strong>
                        {HERO.reward.after}
                    </Typography>

                    <Box id={TOP_ACTION_ID} sx={{ mt: 2.5 }}>
                        <Button
                            variant='contained'
                            color='dojoOrange'
                            size='large'
                            onClick={onStart}
                            sx={{ ...primaryButtonSx, width: { xs: 1, sm: 'auto' }, minWidth: 260 }}
                        >
                            {HERO.start}
                        </Button>
                        <Typography
                            variant='body2'
                            sx={{ mt: 1.25, color: MUTED, textAlign: { xs: 'center', sm: 'left' } }}
                        >
                            {HERO.microcopy}
                        </Typography>
                        {loadFailed && (
                            <Typography
                                role='alert'
                                sx={{ ...bodyFontSx, mt: 1.5, color: '#FF8A7A' }}
                            >
                                The puzzles did not load. Check your connection and tap the button
                                again.
                            </Typography>
                        )}
                    </Box>
                </Box>

                <Box>
                    <StaticBoard fen={HERO_FEN} orientation='white' />
                    <Stack
                        direction='row'
                        sx={{
                            mt: 1.5,
                            pt: 1.5,
                            borderTop: `1px solid ${HAIRLINE}`,
                            justifyContent: 'space-around',
                        }}
                    >
                        {AREAS.map((area) => (
                            <Typography key={area} variant='body2' sx={{ color: MUTED }}>
                                {AREA_LABELS[area]}
                            </Typography>
                        ))}
                    </Stack>
                </Box>
            </Box>
        </TopGround>
    );
}
