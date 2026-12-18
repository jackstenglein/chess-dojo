import { TacticsGuide } from '@/components/guides/TacticsGuide';
import { Link } from '@/components/navigation/Link';
import { Box, Button, Stack, Typography } from '@mui/material';
import {
    Body,
    Condensed,
    HAIRLINE,
    Heading,
    INK_RAISED,
    MUTED,
    OFFER_ELEMENT_ID,
    ORANGE,
    Section,
} from '../../class/sections/shared';
import { primaryButtonSx } from '../../rush/sections/parts';
import { AREAS } from '../assessment/model';
import { AREA_DESCRIPTIONS, AREA_LABELS, COUPON, HOW_IT_WORKS } from '../content';
import { GUIDE_ELEMENT_ID } from './Results';

export function HowItWorks() {
    return (
        <Section sx={{ py: { xs: '4rem', md: '6rem' } }}>
            <Heading description={HOW_IT_WORKS.description}>{HOW_IT_WORKS.heading}</Heading>
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' },
                    gap: { xs: 2, md: 3 },
                }}
            >
                {AREAS.map((area, index) => (
                    <Box
                        key={area}
                        sx={{
                            p: 3,
                            borderRadius: 2,
                            border: `1px solid ${HAIRLINE}`,
                            bgcolor: INK_RAISED,
                        }}
                    >
                        <Condensed sx={{ color: ORANGE, fontSize: '1.1rem' }}>
                            {index + 1}
                        </Condensed>
                        <Condensed sx={{ mt: 0.5, fontSize: '1.6rem' }}>
                            {AREA_LABELS[area]}
                        </Condensed>
                        <Body sx={{ mt: 1 }}>{AREA_DESCRIPTIONS[area]}</Body>
                    </Box>
                ))}
            </Box>
            <Body sx={{ mt: 3, fontSize: '1rem' }}>{HOW_IT_WORKS.source}</Body>
        </Section>
    );
}

/** The Guide to Tactics: a preview until the visitor leaves an email, then all of it. */
export function GuideSection({
    unlocked,
    finished,
    onStart,
}: {
    unlocked: boolean;
    finished: boolean;
    onStart: () => void;
}) {
    return (
        <Section id={GUIDE_ELEMENT_ID} maxWidth='md' sx={{ py: { xs: '4rem', md: '6rem' } }}>
            <Heading
                description={
                    unlocked
                        ? 'Written by the Dojo senseis. Come back to it whenever your tactics stall.'
                        : 'Written by the Dojo senseis: what to solve at your level, and how to solve so the patterns stick.'
                }
            >
                The Guide to Tactics
            </Heading>
            <Box
                sx={{
                    position: 'relative',
                    color: 'rgba(255,255,255,0.88)',
                    '& .MuiTypography-root': { fontSize: '1.1rem', lineHeight: 1.6 },
                    '& li': { mb: 1, fontSize: '1.05rem', lineHeight: 1.55 },
                    ...(unlocked
                        ? {}
                        : { maxHeight: '18rem', overflow: 'hidden', userSelect: 'none' }),
                }}
                aria-hidden={!unlocked}
            >
                <TacticsGuide />
                {!unlocked && (
                    <Box
                        sx={{
                            position: 'absolute',
                            inset: 0,
                            background:
                                'linear-gradient(to bottom, rgba(8,8,15,0) 0%, rgba(8,8,15,0.85) 55%, #08080F 100%)',
                        }}
                    />
                )}
            </Box>
            {!unlocked && (
                <Stack sx={{ mt: 2, alignItems: 'flex-start', gap: 1.5 }}>
                    <Body sx={{ color: 'common.white' }}>
                        {finished
                            ? 'Enter your email at the top of the page to read the whole guide.'
                            : 'Take the test to unlock the whole guide.'}
                    </Body>
                    <Button
                        variant='outlined'
                        color='inherit'
                        onClick={
                            finished
                                ? () => window.scrollTo({ top: 0, behavior: 'smooth' })
                                : onStart
                        }
                    >
                        {finished ? 'Unlock the guide' : 'Start the test'}
                    </Button>
                </Stack>
            )}
        </Section>
    );
}

export function JoinSection({ finished }: { finished: boolean }) {
    return (
        <Box id={OFFER_ELEMENT_ID} sx={{ borderTop: `1px solid ${HAIRLINE}`, bgcolor: INK_RAISED }}>
            <Section maxWidth='md' sx={{ py: { xs: '4rem', md: '6rem' }, textAlign: 'center' }}>
                <Heading
                    center
                    description='Every plan comes with a training plan for your rating, the full Tactics Forger with ladders for every theme, opening and endgame, and a community that trains together.'
                >
                    Train tactics the Dojo way
                </Heading>
                <Button
                    component={Link}
                    href='/prices'
                    variant='contained'
                    color='dojoOrange'
                    size='large'
                    sx={{ ...primaryButtonSx, minWidth: 260 }}
                >
                    See the plans
                </Button>
                {finished && (
                    <Typography variant='body2' sx={{ mt: 1.5, color: MUTED }}>
                        Use code {COUPON.code} at checkout for {COUPON.percentOff}% off.
                    </Typography>
                )}
            </Section>
        </Box>
    );
}
