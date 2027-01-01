'use client';

import { savePendingCheckout } from '@/app/[locale]/class/classLead';
import { Offer, OFFERS, WORKSHOPS_OFFER } from '@/app/[locale]/class/content';
import { Interval, Subscribe, SubscribeBridge } from '@/app/[locale]/class/sections/OfferSection';
import {
    Body,
    Condensed,
    EASE_OUT,
    HAIRLINE,
    INK_RAISED,
    MUTED,
    OFFER_ELEMENT_ID,
    ORANGE,
    Section,
} from '@/app/[locale]/class/sections/shared';
import { AuthStatus, useAuth } from '@/auth/Auth';
import { anton, barlowCondensed } from '@/components/landing/fonts';
import backgroundImage from '@/components/landing/pricing-background.webp';
import { useRouter } from '@/hooks/useRouter';
import { fontFamily } from '@/style/font';
import {
    getSubscriptionTier,
    SubscriptionTier,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { Check, Lock } from '@mui/icons-material';
import { Box, Button, Stack, Typography } from '@mui/material';
import Image from 'next/image';
import { ReactNode, Suspense, useRef, useState } from 'react';
import { PLAN_CARDS, PLANS_COPY } from './content';
import { GREEN } from './JanuaryHero';
import { JANUARY_PROMO } from './promo';
import { useJanuaryUser } from './useJanuaryUser';

/** What the cards promise: the cohort's free February, a member's upgrade, or nothing extra. */
export type PlansMode = 'cohort' | 'member' | 'evergreen';

const ON_ORANGE = '#0b0b12';
const TIER_ORDER: SubscriptionTier[] = [
    SubscriptionTier.Free,
    SubscriptionTier.Basic,
    SubscriptionTier.Lecture,
    SubscriptionTier.GameReview,
];

function money(value: number): string {
    return Number.isInteger(value) ? `$${value}` : `$${value.toFixed(2)}`;
}

/** One line of a plan's receipt: a label on the left, a figure on the right. */
function ReceiptRow({
    label,
    caption,
    note,
    strong,
    children,
}: {
    label: string;
    caption?: string;
    /** Small print under the caption. */
    note?: string;
    /** The row the card is there to say. */
    strong?: boolean;
    children: ReactNode;
}) {
    return (
        <Box sx={{ py: 1.75, borderTop: `1px dashed ${HAIRLINE}` }}>
            <Stack
                direction='row'
                sx={{ gap: 2, alignItems: 'baseline', justifyContent: 'space-between' }}
            >
                <Condensed
                    sx={{
                        fontSize: strong ? '1.4rem' : '1.2rem',
                        fontWeight: 500,
                        color: strong ? 'common.white' : MUTED,
                    }}
                >
                    {label}
                </Condensed>
                {children}
            </Stack>
            {caption && (
                <Typography
                    variant='body2'
                    sx={{
                        mt: 0.25,
                        textAlign: 'right',
                        color: strong ? 'common.white' : MUTED,
                    }}
                >
                    {caption}
                </Typography>
            )}
            {note && (
                <Typography
                    variant='caption'
                    sx={{ display: 'block', mt: 0.75, textAlign: 'right', color: MUTED }}
                >
                    {note}
                </Typography>
            )}
        </Box>
    );
}

function Figure({
    children,
    color,
    small,
}: {
    children: ReactNode;
    color: string;
    small?: boolean;
}) {
    return (
        <Typography
            component='span'
            sx={{
                fontFamily: (theme) => fontFamily(theme, anton),
                fontSize: small ? '1.6rem' : { xs: '2.6rem', md: '3rem' },
                lineHeight: 1,
                whiteSpace: 'nowrap',
                color,
            }}
        >
            {children}
        </Typography>
    );
}

/** The price a January offer makes, set big in the middle of the card: $0 or 50% off. */
function BigPrice({
    value,
    unit,
    caption,
    regular,
}: {
    value: string;
    unit: string;
    caption: string;
    regular: string;
}) {
    return (
        <Box sx={{ py: 2.25, borderTop: `1px dashed ${HAIRLINE}`, textAlign: 'center' }}>
            <Typography
                component='span'
                sx={{
                    display: 'block',
                    mt: 0.5,
                    fontFamily: (theme) => fontFamily(theme, anton),
                    fontSize: { xs: '4.25rem', md: value.length > 3 ? '4.5rem' : '6rem' },
                    lineHeight: 1,
                    whiteSpace: 'nowrap',
                    color: GREEN,
                }}
            >
                {value}
            </Typography>
            <Condensed
                component='span'
                sx={{
                    display: 'block',
                    mt: 0.5,
                    fontSize: '1.5rem',
                    fontWeight: 600,
                    color: 'common.white',
                }}
            >
                {unit}
            </Condensed>
            <Typography variant='body2' sx={{ mt: 0.75, color: 'common.white' }}>
                {caption}
            </Typography>
            <Typography variant='caption' sx={{ display: 'block', mt: 0.75, color: MUTED }}>
                {regular}
            </Typography>
        </Box>
    );
}

function PlanCard({
    offer,
    interval,
    mode,
    rows,
    currentTier,
    cta,
    disabled,
    loading,
    onJoin,
    onSubscribeNow,
}: {
    offer: Offer;
    interval: Interval;
    mode: PlansMode;
    /** How many rows a card has, so the three cards line up row by row. */
    rows: number;
    currentTier: SubscriptionTier;
    cta?: string;
    disabled: boolean;
    loading: boolean;
    onJoin: () => void;
    /** Checkout at the regular price, for a newcomer who wants a paid plan now. */
    onSubscribeNow: () => void;
}) {
    const copy = PLAN_CARDS[offer.tier];
    const featured =
        mode === 'cohort'
            ? offer.tier === SubscriptionTier.Basic
            : offer.tier === WORKSHOPS_OFFER.tier;
    const isCurrent = currentTier === offer.tier;
    const isIncluded = TIER_ORDER.indexOf(offer.tier) < TIER_ORDER.indexOf(currentTier);
    const isUpgrade = TIER_ORDER.indexOf(offer.tier) > TIER_ORDER.indexOf(currentTier);
    const price = offer.price[interval];
    const february = PLANS_COPY.february;
    const yearly = `$${(price * 12).toLocaleString('en-US')}`;
    const upgradePrice = (offer.price.month * (100 - JANUARY_PROMO.upgradeDiscountPercent)) / 100;
    const memberUpgrade = mode === 'member' && isUpgrade;
    const cohortCore = mode === 'cohort' && offer.tier === SubscriptionTier.Basic;
    const cohortUpgrade = mode === 'cohort' && offer.tier !== SubscriptionTier.Basic;
    const buttonLabel = isCurrent
        ? PLANS_COPY.current
        : isIncluded
          ? PLANS_COPY.included
          : memberUpgrade
            ? PLANS_COPY.upgrade.cta(money(price))
            : (cta ?? copy.cta);

    return (
        <Box
            component='li'
            data-testid={`january-plan-${offer.tier}`}
            sx={{
                position: 'relative',
                order: { xs: featured ? -1 : 0, md: 0 },
                display: 'grid',
                gridRow: { md: `span ${rows}` },
                gridTemplateRows: { md: 'subgrid' },
                rowGap: 0,
                p: { xs: 2.5, md: 3.5 },
                pt: { xs: 3.5, md: 4 },
                borderRadius: 3,
                bgcolor: featured ? INK_RAISED : 'rgba(8, 8, 15, 0.55)',
                border: `1px solid ${featured ? ORANGE : HAIRLINE}`,
                boxShadow: featured ? '0 40px 90px -40px rgba(247, 148, 31, 0.45)' : 'none',
            }}
        >
            {copy.tag && (
                <Typography
                    component='span'
                    variant='caption'
                    sx={{
                        position: 'absolute',
                        top: 0,
                        left: '50%',
                        transform: 'translate(-50%, -50%)',
                        px: 1.5,
                        py: 0.4,
                        borderRadius: 1,
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        color: ON_ORANGE,
                        bgcolor: ORANGE,
                    }}
                >
                    {copy.tag}
                </Typography>
            )}

            <Condensed component='h3' sx={{ fontSize: { xs: '2rem', md: '2.25rem' } }}>
                {offer.name}
            </Condensed>
            <Body sx={{ mt: 0.75, fontSize: '1.08rem' }}>{copy.line}</Body>

            <Box component='ul' sx={{ m: 0, mt: 2.5, mb: 3, p: 0, listStyle: 'none' }}>
                {copy.includes.map((item) => (
                    <Stack
                        component='li'
                        key={item}
                        direction='row'
                        sx={{ py: 0.6, gap: 1.25, alignItems: 'flex-start' }}
                    >
                        <Check aria-hidden sx={{ mt: '3px', fontSize: 18, color: ORANGE }} />
                        <Body sx={{ fontSize: '1.05rem', lineHeight: 1.4, color: 'common.white' }}>
                            {item}
                        </Body>
                    </Stack>
                ))}
            </Box>

            {cohortCore || cohortUpgrade || memberUpgrade ? (
                <BigPrice
                    value={
                        cohortCore
                            ? february.value
                            : cohortUpgrade
                              ? PLANS_COPY.cohortUpgrade.value
                              : PLANS_COPY.upgrade.value
                    }
                    unit={
                        cohortCore
                            ? february.unit
                            : cohortUpgrade
                              ? PLANS_COPY.cohortUpgrade.unit
                              : PLANS_COPY.upgrade.unit
                    }
                    caption={
                        cohortCore
                            ? february.caption
                            : cohortUpgrade
                              ? PLANS_COPY.cohortUpgrade.caption
                              : PLANS_COPY.upgrade.caption(money(upgradePrice))
                    }
                    regular={
                        cohortCore
                            ? february.regular(money(price))
                            : cohortUpgrade
                              ? PLANS_COPY.cohortUpgrade.regular(money(price))
                              : PLANS_COPY.upgrade.regular(money(price))
                    }
                />
            ) : (
                <ReceiptRow
                    label={PLANS_COPY.price}
                    caption={interval === 'year' ? `Billed ${yearly} once a year.` : undefined}
                >
                    <Box component='span' sx={{ whiteSpace: 'nowrap' }}>
                        <Figure color={ORANGE}>{money(price)}</Figure>
                        <Condensed
                            component='span'
                            sx={{ ml: 0.75, fontSize: '1.15rem', fontWeight: 500 }}
                        >
                            {PLANS_COPY.perMonth}
                        </Condensed>
                    </Box>
                </ReceiptRow>
            )}

            <Stack sx={{ alignSelf: 'end', mt: 1.5, gap: 0.5 }}>
                <Button
                    fullWidth
                    variant={featured ? 'contained' : 'outlined'}
                    color='dojoOrange'
                    size='large'
                    disabled={disabled || isCurrent || isIncluded}
                    loading={loading}
                    onClick={onJoin}
                    sx={{ minHeight: 52, fontWeight: 600, fontSize: '1.1rem' }}
                >
                    {buttonLabel}
                </Button>
                {mode === 'cohort' && !isCurrent && offer.tier !== SubscriptionTier.Basic && (
                    <Button
                        fullWidth
                        variant='text'
                        disabled={disabled}
                        onClick={onSubscribeNow}
                        data-testid={`january-plan-${offer.tier}-now`}
                        sx={{
                            minHeight: 44,
                            fontWeight: 500,
                            textTransform: 'none',
                            color: MUTED,
                            textDecoration: 'underline',
                            textUnderlineOffset: '3px',
                            '&:hover': { color: 'common.white', textDecoration: 'underline' },
                        }}
                    >
                        {PLANS_COPY.subscribeNow(money(price))}
                    </Button>
                )}
            </Stack>
        </Box>
    );
}

export interface JanuaryPlansProps {
    mode: PlansMode;
    /** Where a logged-out buyer comes back to after signing up. */
    redirectUri: string;
    /** The heading is the page's h1 on the pricing page. */
    headingLevel?: 'h1' | 'h2';
    /** Replaces each plan's own join button label. */
    cta?: string;
    /** Called when a join button is clicked, before checkout starts. */
    onJoinClick?: (offer: Offer, interval: Interval) => void;
}

/**
 * The three plans side by side. Each card ends in a short receipt: what the same thing
 * costs bought on its own, what the member pays, and what the January offer adds.
 */
export function JanuaryPlans({
    mode,
    redirectUri,
    headingLevel = 'h2',
    cta,
    onJoinClick,
}: JanuaryPlansProps) {
    const router = useRouter();
    const { status } = useAuth();
    const user = useJanuaryUser();
    const [pickedInterval, setInterval] = useState<Interval>(
        mode === 'evergreen' ? 'year' : 'month',
    );
    const offerMode = mode !== 'evergreen';
    // The January offers are monthly, and the mode can switch after the first render.
    const interval: Interval = offerMode ? 'month' : pickedInterval;
    const [loading, setLoading] = useState(false);
    const [picked, setPicked] = useState<SubscriptionTier>();
    const subscribeRef = useRef<Subscribe>(null);
    const copy = PLANS_COPY[mode];
    const currentTier = getSubscriptionTier(user);
    // Name, line, list, price and button.
    const rows = 5;

    const onJoin = (offer: Offer) => {
        onJoinClick?.(offer, interval);
        setPicked(offer.tier);
        if (status !== AuthStatus.Authenticated) {
            savePendingCheckout(offer.tier, interval);
            router.push(`/signup?redirectUri=${encodeURIComponent(redirectUri)}`);
            return;
        }
        subscribeRef.current?.(offer, interval);
    };

    return (
        <Box
            id={OFFER_ELEMENT_ID}
            data-testid='january-plans'
            sx={{
                position: 'relative',
                overflow: 'hidden',
                isolation: 'isolate',
                scrollMarginTop: 'var(--navbar-height, 0px)',
                background: 'linear-gradient(270deg, #141422 0%, #06060B 100%)',
            }}
        >
            <Box aria-hidden sx={{ position: 'absolute', inset: 0, zIndex: -1, opacity: 0.06 }}>
                <Image
                    src={backgroundImage}
                    alt=''
                    fill
                    sizes='100vw'
                    style={{ objectFit: 'cover' }}
                />
            </Box>
            <Suspense fallback={null}>
                <SubscribeBridge subscribeRef={subscribeRef} onLoadingChange={setLoading} />
            </Suspense>

            <Section sx={{ py: { xs: '4rem', md: '6rem' } }}>
                <Box
                    sx={{
                        mx: 'auto',
                        mb: { xs: 3, md: 4 },
                        maxWidth: '46rem',
                        textAlign: 'center',
                    }}
                >
                    <Typography
                        component={headingLevel}
                        sx={{
                            fontFamily: (theme) => fontFamily(theme, barlowCondensed),
                            fontWeight: 500,
                            fontSize: { xs: '2.5rem', md: '3.75rem' },
                            lineHeight: 1.05,
                            textWrap: 'balance',
                        }}
                    >
                        {copy.heading}
                    </Typography>
                    <Body sx={{ mt: 2, fontSize: { xs: '1.15rem', md: '1.3rem' } }}>
                        {copy.description}
                    </Body>
                </Box>

                {mode === 'cohort' && status !== AuthStatus.Authenticated && (
                    <Stack
                        data-testid='january-plans-members'
                        direction={{ xs: 'column', sm: 'row' }}
                        sx={{
                            mx: 'auto',
                            mb: { xs: 4.5, md: 5.5 },
                            px: { xs: 2.5, md: 3 },
                            py: 1.5,
                            gap: { xs: 1, sm: 2 },
                            maxWidth: '52rem',
                            alignItems: { xs: 'flex-start', sm: 'center' },
                            borderRadius: 2,
                            border: `1px solid ${HAIRLINE}`,
                            bgcolor: 'rgba(255, 255, 255, 0.04)',
                        }}
                    >
                        <Body sx={{ flex: 1, fontSize: '1.05rem', color: 'common.white' }}>
                            <Box component='strong' sx={{ color: ORANGE }}>
                                {PLANS_COPY.cohort.members.lead}
                            </Box>{' '}
                            {PLANS_COPY.cohort.members.text}
                        </Body>
                        <Button
                            variant='outlined'
                            color='dojoOrange'
                            onClick={() =>
                                router.push(
                                    `/signin?redirectUri=${encodeURIComponent(redirectUri)}`,
                                )
                            }
                            sx={{ flexShrink: 0, fontWeight: 600 }}
                        >
                            {PLANS_COPY.cohort.members.cta}
                        </Button>
                    </Stack>
                )}

                {!offerMode && (
                    <Stack
                        role='radiogroup'
                        aria-label={PLANS_COPY.billing.label}
                        direction='row'
                        sx={{
                            mx: 'auto',
                            mb: { xs: 4.5, md: 5.5 },
                            p: 0.5,
                            gap: 0.5,
                            width: 'fit-content',
                            borderRadius: 2,
                            border: `1px solid ${HAIRLINE}`,
                        }}
                    >
                        {(['month', 'year'] as const).map((option) => (
                            <Box
                                key={option}
                                component='button'
                                type='button'
                                role='radio'
                                aria-checked={interval === option}
                                onClick={() => setInterval(option)}
                                sx={{
                                    minHeight: 44,
                                    px: 2.5,
                                    font: 'inherit',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    border: 0,
                                    borderRadius: 1.5,
                                    color: interval === option ? ON_ORANGE : 'common.white',
                                    bgcolor: interval === option ? ORANGE : 'transparent',
                                    transition: `background-color 250ms ${EASE_OUT}, color 250ms ${EASE_OUT}`,
                                    '&:hover': {
                                        bgcolor:
                                            interval === option
                                                ? ORANGE
                                                : 'rgba(255, 255, 255, 0.08)',
                                    },
                                    '&:active': { transform: 'translateY(1px)' },
                                    '&:focus-visible': {
                                        outline: `2px solid ${ORANGE}`,
                                        outlineOffset: '3px',
                                    },
                                }}
                            >
                                {PLANS_COPY.billing[option]}
                            </Box>
                        ))}
                    </Stack>
                )}

                <Box
                    component='ul'
                    sx={{
                        m: 0,
                        p: 0,
                        listStyle: 'none',
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
                        columnGap: 2.5,
                        rowGap: { xs: 3.5, md: 0 },
                    }}
                >
                    {OFFERS.map((offer) => (
                        <PlanCard
                            key={offer.tier}
                            offer={offer}
                            interval={interval}
                            mode={mode}
                            rows={rows}
                            currentTier={currentTier}
                            cta={
                                mode === 'cohort' && offer.tier === SubscriptionTier.Basic
                                    ? PLANS_COPY.cohort.cta
                                    : cta
                            }
                            disabled={status === AuthStatus.Loading}
                            loading={loading && picked === offer.tier}
                            onJoin={() => onJoin(offer)}
                            onSubscribeNow={() => onJoin(offer)}
                        />
                    ))}
                </Box>

                <Stack
                    direction='row'
                    sx={{
                        mt: 3,
                        gap: 0.75,
                        justifyContent: 'center',
                        alignItems: 'center',
                        color: MUTED,
                    }}
                >
                    <Lock aria-hidden sx={{ fontSize: 16 }} />
                    <Typography variant='body2'>
                        {mode === 'cohort'
                            ? `${PLANS_COPY.cohort.note} ${PLANS_COPY.checkout}`
                            : mode === 'member'
                              ? `${PLANS_COPY.member.note} ${PLANS_COPY.checkout}`
                              : PLANS_COPY.checkout}
                    </Typography>
                </Stack>
                <Body
                    sx={{
                        mt: 1.5,
                        mx: 'auto',
                        maxWidth: '50rem',
                        fontSize: '0.88rem',
                        textAlign: 'center',
                    }}
                >
                    {PLANS_COPY.footnote}
                </Body>
            </Section>
        </Box>
    );
}
