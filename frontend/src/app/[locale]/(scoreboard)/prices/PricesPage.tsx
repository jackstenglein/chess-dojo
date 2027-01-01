'use client';

import { JANUARY_FAQ, PRICES_COPY, PROOF_STATS } from '@/components/january/content';
import { JanuaryJourney } from '@/components/january/JanuaryJourney';
import { JanuaryPlans, PlansMode } from '@/components/january/JanuaryPlans';
import { JanuaryPreviewBadge } from '@/components/january/JanuaryPreviewBadge';
import { MemberVoices } from '@/components/january/MemberVoices';
import { getJanuaryAudience, getJanuaryPhase } from '@/components/january/promo';
import { trackJanuary } from '@/components/january/track';
import { useJanuaryNow } from '@/components/january/useJanuaryNow';
import { useJanuaryUser, useUserPending } from '@/components/january/useJanuaryUser';
import { Link } from '@/components/navigation/Link';
import LoadingPage from '@/loading/LoadingPage';
import { PlayArrow } from '@mui/icons-material';
import { Box, Button, Stack } from '@mui/material';
import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { FAQ } from '../../class/content';
import { Faq } from '../../class/sections/Faq';
import { ProofBand } from '../../class/sections/ProofBand';
import { Senseis } from '../../class/sections/Senseis';
import {
    Body,
    Condensed,
    HAIRLINE,
    INK_RAISED,
    LIVE_CLASSES_ELEMENT_ID,
    pageSx,
    scrollToOffer,
    Section,
} from '../../class/sections/shared';

const PAGE_PATH = '/prices';

/** The class page's questions about choosing a plan. The cost is already on this page. */
const PLAN_QUESTIONS = FAQ.filter((item) =>
    [
        'Which plan should I pick?',
        'What if it isn’t for me?',
        'How much time do I need?',
        'I’m rated 600, or I don’t have a rating yet. Is this for me?',
        'What happens in a live class?',
    ].includes(item.question),
);

/** The January questions a buyer has at the price: the rule, the free months and leaving. */
const JANUARY_QUESTIONS = JANUARY_FAQ.filter((item) =>
    [
        'What exactly do I have to do in January?',
        'Do I pay anything in January?',
        'When do I get Core free in February?',
        'What if I don’t want to stay after February?',
    ].includes(item.question),
);

export interface PricesPageProps {
    /** When the server rendered the page, in milliseconds. */
    serverNow?: number;
    /** The ?at= date of a dev preview. */
    serverAt?: string;
    /** Whether the request carried a sign-in session. */
    hasSession?: boolean;
}

/**
 * The three plans first, with the January offer on them while it runs. Then what members
 * say, the senseis, a free class and the usual questions.
 */
export function PricesPage({ serverNow, serverAt, hasSession }: PricesPageProps) {
    const user = useJanuaryUser();
    const pending = useUserPending(hasSession);
    const now = useJanuaryNow(serverNow, serverAt);
    // A paywall sends buyers here with ?redirect=; keep it through signup so checkout returns them.
    const redirect = useSearchParams().get('redirect');
    const redirectUri = redirect
        ? `${PAGE_PATH}?redirect=${encodeURIComponent(redirect)}`
        : PAGE_PATH;
    const phase = now ? getJanuaryPhase(now) : 'before';
    const audience = getJanuaryAudience(user);

    let mode: PlansMode = 'evergreen';
    if (phase === 'signup' && audience === 'newcomer') {
        mode = 'cohort';
    } else if ((phase === 'signup' || phase === 'training') && audience === 'member') {
        mode = 'member';
    }

    useEffect(() => {
        if (!pending && mode !== 'evergreen') {
            trackJanuary('view', { placement: 'prices', audience });
        }
    }, [pending, mode, audience]);

    if (pending) {
        return <LoadingPage />;
    }

    return (
        <>
            <Box className='dark' sx={pageSx} data-testid='prices-plans'>
                <JanuaryPlans
                    mode={mode}
                    redirectUri={redirectUri}
                    headingLevel='h1'
                    onJoinClick={(offer, interval) =>
                        trackJanuary('cta', {
                            placement: 'prices_offer',
                            action: `join_${interval}`,
                            tier: offer.tier,
                            audience,
                        })
                    }
                />
                {mode === 'cohort' && (
                    <JanuaryJourney
                        onCta={() => {
                            trackJanuary('cta', {
                                placement: 'prices_journey',
                                action: 'join',
                                audience,
                            });
                            scrollToOffer();
                        }}
                    />
                )}
                <ProofBand stats={PROOF_STATS} />
                <MemberVoices />
                <Senseis />

                <Section sx={{ py: { xs: '1rem', md: '1.5rem' } }}>
                    <Stack
                        direction={{ xs: 'column', md: 'row' }}
                        sx={{
                            gap: { xs: 2.5, md: 4 },
                            p: { xs: 3, md: 5 },
                            alignItems: { xs: 'flex-start', md: 'center' },
                            justifyContent: 'space-between',
                            bgcolor: INK_RAISED,
                            border: `1px solid ${HAIRLINE}`,
                            borderRadius: 3,
                        }}
                    >
                        <Box sx={{ maxWidth: '42rem' }}>
                            <Condensed
                                component='h2'
                                sx={{ fontSize: { xs: '1.9rem', md: '2.4rem' } }}
                            >
                                {PRICES_COPY.freeClass.heading}
                            </Condensed>
                            <Body sx={{ mt: 1.25 }}>{PRICES_COPY.freeClass.body}</Body>
                        </Box>
                        <Button
                            component={Link}
                            href={`/live-classes#${LIVE_CLASSES_ELEMENT_ID}`}
                            variant='contained'
                            color='dojoOrange'
                            size='large'
                            startIcon={<PlayArrow />}
                            sx={{ minHeight: 52, px: 3.5, fontWeight: 600, flexShrink: 0 }}
                        >
                            {PRICES_COPY.freeClass.cta}
                        </Button>
                    </Stack>
                </Section>

                <Faq
                    items={
                        mode === 'cohort'
                            ? [...JANUARY_QUESTIONS, ...PLAN_QUESTIONS]
                            : PLAN_QUESTIONS
                    }
                    heading={PRICES_COPY.faqHeading}
                />
            </Box>

            <JanuaryPreviewBadge />
        </>
    );
}
