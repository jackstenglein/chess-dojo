'use client';

import {
    CLOSING_COPY,
    HeroVariant,
    JANUARY_FAQ,
    MEMBER_OFFER_TERMS,
    PROOF_STATS,
    STICKY_COPY,
} from '@/components/january/content';
import { INVITE_ELEMENT_ID, InviteFriend } from '@/components/january/InviteFriend';
import { JanuaryHero } from '@/components/january/JanuaryHero';
import { JanuaryJourney } from '@/components/january/JanuaryJourney';
import { JanuaryPlans } from '@/components/january/JanuaryPlans';
import { JanuaryPreviewBadge } from '@/components/january/JanuaryPreviewBadge';
import { JanuaryMemberSteps, JanuarySeminars } from '@/components/january/JanuarySteps';
import { MemberVoices } from '@/components/january/MemberVoices';
import { getJanuaryAngle, getJanuaryAudience, getJanuaryPhase } from '@/components/january/promo';
import { trackJanuary } from '@/components/january/track';
import { useJanuaryNow } from '@/components/january/useJanuaryNow';
import { useJanuaryUser, useUserPending } from '@/components/january/useJanuaryUser';
import { Link } from '@/components/navigation/Link';
import LoadingPage from '@/loading/LoadingPage';
import {
    getSubscriptionTier,
    SubscriptionTier,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { CalendarMonth, Groups, OndemandVideo } from '@mui/icons-material';
import { Box, Button, Stack } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ClassId, FAQ } from '../../class/content';
import { Closing } from '../../class/sections/Closing';
import { Faq } from '../../class/sections/Faq';
import { GateDialog } from '../../class/sections/GateDialog';
import { LiveClasses } from '../../class/sections/LiveClasses';
import { Objections } from '../../class/sections/Objections';
import { OfferSection } from '../../class/sections/OfferSection';
import { ProofBand } from '../../class/sections/ProofBand';
import { Senseis } from '../../class/sections/Senseis';
import {
    Body,
    Condensed,
    HAIRLINE,
    Heading,
    InkGround,
    LIVE_CLASSES_ELEMENT_ID,
    ORANGE,
    pageSx,
    scrollToOffer,
    Section,
    useClassAccess,
} from '../../class/sections/shared';
import { StickyOfferBar } from '../../class/sections/StickyOfferBar';
import { StuckWeek } from '../../class/sections/StuckWeek';
import { TheSystem } from '../../class/sections/TheSystem';
import { WeekCalendar } from '../../class/sections/WeekCalendar';
import { getLiveClassesFaq } from '../help/liveClasses';
import { LiveClassesList } from '../learn/live-classes/LiveClassesList';
import { compareLiveClasses } from '../learn/live-classes/liveClassUtils';
import { useLiveClasses } from '../learn/live-classes/useLiveClasses';

const PAGE_PATH = '/live-classes';

const CLASS_FAQ = FAQ;

function scrollToId(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
}

export interface LiveClassesPageProps {
    /** When the server rendered the page, in milliseconds. */
    serverNow?: number;
    /** The ?at= date of a dev preview. */
    serverAt?: string;
    /** The ?angle= of the link that brought the visitor: gift or resolution. */
    angle?: string;
    /** Whether the request carried a sign-in session. */
    hasSession?: boolean;
}

/**
 * The live classes page. Visitors and Core members get the pitch for the classes,
 * which carries the January Starter Cohort offer while it runs. Members who already
 * have live classes get their week and the class list.
 */
export default function LiveClassesPage({
    serverNow,
    serverAt,
    angle,
    hasSession,
}: LiveClassesPageProps) {
    const user = useJanuaryUser();
    const pending = useUserPending(hasSession);
    const now = useJanuaryNow(serverNow, serverAt);
    const phase = now ? getJanuaryPhase(now) : 'before';
    const audience = getJanuaryAudience(user);
    const tier = getSubscriptionTier(user);
    const hasLiveClasses =
        tier === SubscriptionTier.Lecture || tier === SubscriptionTier.GameReview;

    const januaryAngle = getJanuaryAngle(now ?? new Date(0), angle);
    const cohortOffer = phase === 'signup' && audience === 'newcomer';
    const memberOffer = (phase === 'signup' || phase === 'training') && audience === 'member';
    const variant: HeroVariant = cohortOffer ? januaryAngle : memberOffer ? 'member' : 'evergreen';

    useEffect(() => {
        if (!pending && variant !== 'evergreen') {
            trackJanuary('view', { placement: 'hub', angle: januaryAngle, audience });
        }
    }, [pending, variant, januaryAngle, audience]);

    if (pending) {
        return <LoadingPage />;
    }

    if (hasLiveClasses) {
        return (
            <MemberLiveClasses
                isGameReviewUser={tier === SubscriptionTier.GameReview}
                memberOffer={memberOffer}
            />
        );
    }

    return (
        <SalesPage
            variant={variant}
            cohortOffer={cohortOffer}
            memberOffer={memberOffer}
            onTrack={(placement, action, offerTier) =>
                trackJanuary('cta', {
                    placement,
                    action,
                    tier: offerTier,
                    angle: cohortOffer ? januaryAngle : undefined,
                    audience,
                })
            }
        />
    );
}

type TrackCta = (
    placement:
        'hub_hero' | 'hub_journey' | 'hub_offer' | 'hub_sticky' | 'hub_invite' | 'hub_seminar',
    action: string,
    tier?: string,
) => void;

function SalesPage({
    variant,
    cohortOffer,
    memberOffer,
    onTrack,
}: {
    variant: HeroVariant;
    cohortOffer: boolean;
    memberOffer: boolean;
    onTrack: TrackCta;
}) {
    const hasAccess = useClassAccess();
    const [unlocked, setUnlocked] = useState<ClassId[]>([]);
    const [gateFor, setGateFor] = useState<ClassId>();
    const promo = cohortOffer || memberOffer;

    const onPlay = (classId: ClassId) => {
        if (hasAccess) {
            setUnlocked((current) => [...current, classId]);
        } else {
            setGateFor(classId);
        }
    };

    const onUnlocked = (classId: ClassId) => {
        setGateFor(undefined);
        setUnlocked((current) => [...current, classId]);
    };

    const watchFreeClass = () => {
        scrollToId(LIVE_CLASSES_ELEMENT_ID);
        onPlay(ClassId.enum.CALCULATION);
    };

    const onHeroSecondary = () => {
        if (variant === 'gift') {
            onTrack('hub_hero', 'invite');
            scrollToId(INVITE_ELEMENT_ID);
        } else if (variant === 'member') {
            onTrack('hub_hero', 'see_classes');
            scrollToId(LIVE_CLASSES_ELEMENT_ID);
        } else {
            onTrack('hub_hero', 'free_class');
            watchFreeClass();
        }
    };

    const invite = cohortOffer && (
        <InviteFriend onInvite={(how) => onTrack('hub_invite', `invite_${how}`)} />
    );

    const plans = (
        <JanuaryPlans
            mode={cohortOffer ? 'cohort' : memberOffer ? 'member' : 'evergreen'}
            redirectUri={PAGE_PATH}
            onJoinClick={(offer, interval) => onTrack('hub_offer', `join_${interval}`, offer.tier)}
        />
    );

    return (
        <Box className='dark' sx={pageSx} data-testid='live-classes-sales'>
            <JanuaryHero
                variant={variant}
                onPrimary={() => {
                    onTrack('hub_hero', 'join');
                    scrollToOffer();
                }}
                onSecondary={onHeroSecondary}
            />
            <ProofBand stats={PROOF_STATS} />

            {cohortOffer && (
                <JanuaryJourney
                    onCta={() => {
                        onTrack('hub_journey', 'join');
                        scrollToOffer();
                    }}
                />
            )}
            {memberOffer && <JanuaryMemberSteps />}
            {promo && plans}
            {cohortOffer && (
                <JanuarySeminars
                    onAddSeminar={(_, calendar) => onTrack('hub_seminar', `calendar_${calendar}`)}
                />
            )}
            {variant === 'gift' && invite}

            <LiveClasses playing={unlocked.includes(ClassId.enum.CALCULATION)} onPlay={onPlay} />
            <Senseis />
            <MemberVoices />
            <InkGround>
                <StuckWeek />
                <TheSystem />
            </InkGround>
            {variant !== 'gift' && invite}
            <Objections />
            {!promo && plans}

            <Faq
                items={cohortOffer ? [...JANUARY_FAQ, ...CLASS_FAQ] : CLASS_FAQ}
                heading={cohortOffer ? 'Questions about January' : 'Questions before you join'}
            />
            <Closing
                onWatch={watchFreeClass}
                title={cohortOffer ? CLOSING_COPY.title : undefined}
                body={cohortOffer ? CLOSING_COPY.body : undefined}
                cta={cohortOffer ? CLOSING_COPY.cta : undefined}
            />
            <StickyOfferBar
                message={cohortOffer ? STICKY_COPY.message : undefined}
                cta={cohortOffer ? STICKY_COPY.cta : undefined}
                onClick={() => {
                    onTrack('hub_sticky', 'join');
                    scrollToOffer();
                }}
            />
            <GateDialog
                classId={gateFor}
                onClose={() => setGateFor(undefined)}
                onUnlocked={onUnlocked}
            />
            <JanuaryPreviewBadge />
        </Box>
    );
}

/** What members with live classes see: their week, the class list and where to watch. */
function MemberLiveClasses({
    isGameReviewUser,
    memberOffer,
}: {
    isGameReviewUser: boolean;
    memberOffer: boolean;
}) {
    const t = useTranslations('help');
    const { classes } = useLiveClasses();
    const workshops =
        classes?.filter((c) => c.type === SubscriptionTier.Lecture).sort(compareLiveClasses) ?? [];

    const links = [
        { href: '/learn/live-classes', label: 'Watch recordings', icon: <OndemandVideo /> },
        { href: '/calendar', label: 'Class calendar', icon: <CalendarMonth /> },
        ...(isGameReviewUser
            ? [{ href: '/profile?view=classes', label: 'My review team', icon: <Groups /> }]
            : []),
    ];

    return (
        <Box className='dark' sx={pageSx} data-testid='live-classes-member'>
            {memberOffer && (
                <>
                    <JanuaryHero
                        variant='member'
                        onPrimary={scrollToOffer}
                        onSecondary={() => scrollToId(LIVE_CLASSES_ELEMENT_ID)}
                    />
                    <JanuaryMemberSteps />
                </>
            )}

            <Section id={LIVE_CLASSES_ELEMENT_ID} sx={{ pb: { xs: 3, md: 4 } }}>
                <Heading sx={{ mb: { xs: 3, md: 4 } }}>Your live classes this week</Heading>
                <Stack direction='row' sx={{ mb: 4, gap: 1.5, flexWrap: 'wrap' }}>
                    {links.map((link) => (
                        <Button
                            key={link.href}
                            component={Link}
                            href={link.href}
                            variant='outlined'
                            color='inherit'
                            startIcon={link.icon}
                            sx={{ minHeight: 44, borderColor: 'rgba(255, 255, 255, 0.5)' }}
                        >
                            {link.label}
                        </Button>
                    ))}
                </Stack>
                <WeekCalendar />
            </Section>

            <Section sx={{ pt: { xs: 3, md: 4 } }}>
                <Condensed
                    component='h2'
                    sx={{ mb: 3, fontSize: { xs: '2.25rem', md: '2.75rem' }, fontWeight: 500 }}
                >
                    Every workshop course
                </Condensed>
                <LiveClassesList
                    classes={workshops}
                    onTagClick={() => null}
                    selectedTags={[]}
                    variant='grid'
                />
            </Section>

            {!isGameReviewUser && (
                <OfferSection
                    redirectUri={PAGE_PATH}
                    defaultInterval='month'
                    heading='Want a sensei on your own games?'
                    description='Sensei Review puts you on a team of about 10 players at your rating, with a weekly peer review and a weekly review with a GM or IM.'
                    terms={
                        memberOffer
                            ? { month: MEMBER_OFFER_TERMS, year: MEMBER_OFFER_TERMS }
                            : undefined
                    }
                />
            )}

            <Section maxWidth='md'>
                <Heading center>Questions about live classes</Heading>
                {getLiveClassesFaq(t).items.map((item) => (
                    <Box key={item.title} sx={{ py: 2.5, borderBottom: `1px solid ${HAIRLINE}` }}>
                        <Condensed component='h3' sx={{ fontSize: '1.4rem', color: ORANGE }}>
                            {item.title}
                        </Condensed>
                        <Body sx={{ mt: 1 }}>{item.content}</Body>
                    </Box>
                ))}
            </Section>
            <JanuaryPreviewBadge />
        </Box>
    );
}
