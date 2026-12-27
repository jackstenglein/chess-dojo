import { TacticsGuide } from '@/components/guides/TacticsGuide';
import { Box, Button, Stack } from '@mui/material';
import {
    Body,
    Condensed,
    HAIRLINE,
    Heading,
    INK_RAISED,
    MUTED,
    Section,
} from '../../class/sections/shared';
import { TESTS } from '../assessment/model';
import { HOW_IT_WORKS, TEST_LENGTH, TEST_LOOK } from '../content';
import { HOW_IT_WORKS_ELEMENT_ID } from './FloatingNav';
import { GUIDE_ELEMENT_ID } from './Results';

export function HowItWorks() {
    return (
        <Section id={HOW_IT_WORKS_ELEMENT_ID} sx={{ py: { xs: '4rem', md: '6rem' } }}>
            <Heading description={HOW_IT_WORKS.description}>{HOW_IT_WORKS.heading}</Heading>
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' },
                    gap: { xs: 2, md: 3 },
                }}
            >
                {TESTS.map((test) => (
                    <Box
                        key={test}
                        sx={{
                            p: 3,
                            borderRadius: 2,
                            border: `1px solid ${HAIRLINE}`,
                            borderTop: `4px solid ${TEST_LOOK[test].color}`,
                            bgcolor: INK_RAISED,
                            display: 'flex',
                            flexDirection: 'column',
                        }}
                    >
                        <Condensed sx={{ fontSize: '1.6rem', color: TEST_LOOK[test].color }}>
                            {TEST_LOOK[test].label}
                        </Condensed>
                        <Body sx={{ mt: 1, flexGrow: 1 }}>{TEST_LOOK[test].description}</Body>
                        <Body sx={{ mt: 1, fontSize: '0.95rem', color: MUTED }}>{TEST_LENGTH}</Body>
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
    onUnlock,
}: {
    unlocked: boolean;
    finished: boolean;
    /** Goes to the tests. */
    onStart: () => void;
    /** Opens the results that hold the guide form. */
    onUnlock: () => void;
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
                            ? 'Enter your email with your results to read the whole guide.'
                            : 'Take any of the three tests to unlock the whole guide.'}
                    </Body>
                    <Button
                        variant='outlined'
                        color='inherit'
                        onClick={finished ? onUnlock : onStart}
                    >
                        {finished ? 'Unlock the guide' : 'Take a test'}
                    </Button>
                </Stack>
            )}
        </Section>
    );
}
