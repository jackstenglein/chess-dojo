'use client';

import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { Button } from '@mui/material';
import { CSSProperties, PointerEvent, ReactNode, useId, useState } from 'react';
import { Inclusion, PRICING } from '../../content/pricing';
import { ANCHORS, Interval, WORKSHOPS } from '../../content/shared';
import { useJoin } from '../../join';
import { useReveal } from '../../motion';
import s from '../../page.module.css';
import { accent, Kind, kindVar } from '../../palette';
import { JoinButton, Section, SectionHeading, SectionProps, Tick } from '../../ui';
import p from './pricing.module.css';

const INTERVALS: Interval[] = ['month', 'year'];

type Plan = typeof PRICING.workshops | typeof PRICING.senseiReview;

/**
 * Pricing: Workshops on the left, Sensei Review on the right and leading. One toggle sets the
 * billing interval for both cards and for every join button on the page. The site nav's
 * "Join Sensei Review" scrolls here (#join).
 */
export function Pricing({ ground }: SectionProps) {
    const { tier, mode } = useJoin();
    const hasWorkshops = tier === SubscriptionTier.Lecture || tier === SubscriptionTier.GameReview;

    return (
        <Section id={ANCHORS.pricing} ground={ground}>
            <div className={p.top}>
                <div>
                    <SectionHeading
                        id={ANCHORS.pricing}
                        title={PRICING.headline}
                        intro={PRICING.sentence}
                    />
                </div>
                <BillingToggle />
            </div>

            <div className={p.cards}>
                <PlanCard plan={PRICING.workshops} kind='workshop'>
                    {hasWorkshops ? (
                        <Status>{PRICING.workshops.included}</Status>
                    ) : (
                        <WorkshopsButton />
                    )}
                </PlanCard>
                <PlanCard plan={PRICING.senseiReview} kind='sensei' lead delay={90}>
                    {mode === 'current' && <Status>{PRICING.senseiReview.current}</Status>}
                    <JoinButton location='pricing' />
                </PlanCard>
            </div>

            <div className={p.foot}>
                <p className={p.cancel}>{PRICING.cancel}</p>
                <p className={p.small}>{PRICING.smallPrint}</p>
            </div>
        </Section>
    );
}

/** Monthly or yearly. The thumb slides to the picked side, and turns back mid-way if asked. */
function BillingToggle() {
    const { interval, setInterval } = useJoin();
    return (
        <div className={p.toggle} data-interval={interval}>
            <span className={p.thumb} aria-hidden />
            {INTERVALS.map((option) => (
                <button
                    key={option}
                    type='button'
                    aria-pressed={interval === option}
                    onClick={() => setInterval(option)}
                >
                    <span>{PRICING.toggle[option]}</span>
                </button>
            ))}
        </div>
    );
}

/**
 * A plan. The card's surface is its own layer, so the leading card can stand taller than its
 * neighbour while the rows of the two still line up, and so a soft light can follow the pointer
 * across it. The card's parts arrive in order the first time it scrolls into view.
 */
function PlanCard({
    plan,
    kind,
    lead = false,
    delay = 0,
    children,
}: {
    plan: Plan;
    /** The plan's meaning colour: its dot, its edge, its saving chip. */
    kind: Kind;
    /** The offer this page sells: larger, raised and lit. */
    lead?: boolean;
    delay?: number;
    /** The card's button, or what a member sees in its place. */
    children: ReactNode;
}) {
    const { interval } = useJoin();
    const nameId = useId();
    const ref = useReveal<HTMLElement>({ delay, threshold: 0.15 });

    return (
        <article
            ref={ref}
            className={p.card}
            data-lead={lead}
            style={accent(kindVar(kind))}
            aria-labelledby={nameId}
            {...(lead && { onPointerMove: aimLight, onPointerLeave: restLight })}
        >
            <span className={p.surface} aria-hidden />
            <h3 id={nameId} className={`${s.h3} ${p.name}`} data-chunk>
                <i className={s.dot} aria-hidden />
                {plan.name}
            </h3>
            <p className={`${s.body} ${p.tagline}`} data-chunk>
                {plan.tagline}
            </p>
            <Price label={plan.price[interval]} amount={plan.offer.price[interval]} />
            <p className={p.note} data-chunk>
                <span>{plan.billing[interval]}</span>
                {interval === 'year' && (
                    <>
                        {' '}
                        <em className={`${s.chip} ${p.saving}`}>{plan.saving}</em>
                    </>
                )}
            </p>
            <div className={p.action} data-chunk>
                {children}
            </div>
            <Inclusions items={plan.inclusions} />
        </article>
    );
}

/**
 * What the plan includes. The list sits at the foot of a tall card, so it has an entrance of
 * its own, for when it is on screen: the lines arrive in order and each tick draws in, in the
 * colour of its kind.
 */
function Inclusions({ items }: { items: Inclusion[] }) {
    const ref = useReveal<HTMLUListElement>();
    return (
        <ul ref={ref} className={p.list}>
            {items.map((item, index) => (
                <li key={item.text} style={{ '--i': index } as CSSProperties}>
                    <Tick accent={item.kind && kindVar(item.kind)} className={p.tick} />
                    {item.text}
                </li>
            ))}
        </ul>
    );
}

/** Points the leading card's light at the pointer. Mouse and pen only: a finger has no hover. */
function aimLight(event: PointerEvent<HTMLElement>) {
    const card = event.currentTarget;
    const surface = card.firstElementChild;
    if (event.pointerType === 'touch' || !surface) {
        return;
    }
    const box = surface.getBoundingClientRect();
    card.style.setProperty('--sr-light-x', `${event.clientX - box.left}px`);
    card.style.setProperty('--sr-light-y', `${event.clientY - box.top}px`);
}

/** The light goes back to its resting place, above the card. */
function restLight(event: PointerEvent<HTMLElement>) {
    event.currentTarget.style.removeProperty('--sr-light-x');
    event.currentTarget.style.removeProperty('--sr-light-y');
}

/**
 * A price such as "$180 a month". The label is what is read out; the figure on screen is the
 * same number, drawn large, and its digits roll when the interval changes.
 */
function Price({ label, amount }: { label: string; amount: number }) {
    const [before, after] = label.split(String(amount));
    return (
        <p className={p.price} data-chunk>
            <span className={s.srOnly}>{label}</span>
            <span aria-hidden>
                <b>
                    {before}
                    <Amount value={amount} />
                </b>
                {after}
            </span>
        </p>
    );
}

/**
 * A number whose changed digits roll to the new value: down when the price falls, up when it
 * rises. Every digit keeps its tabular width, so nothing around it moves. The digit that leaves
 * is drawn by CSS from `data-was`, so the text of the page only ever holds the current price,
 * and under reduced motion the new digits are simply there.
 */
function Amount({ value }: { value: number }) {
    const [shown, setShown] = useState({ now: value, was: value });
    if (shown.now !== value) {
        setShown({ now: value, was: shown.now });
    }
    const now = String(value);
    const was = String(shown.was).padStart(now.length);

    return (
        <span className={p.amount} data-roll={value < shown.was ? 'down' : 'up'}>
            {Array.from(now, (digit, index) => (
                <span
                    key={`${index}-${digit}`}
                    className={p.digit}
                    data-was={was[index] !== digit ? was[index] : undefined}
                    style={{ '--i': index } as CSSProperties}
                >
                    <i>{digit}</i>
                </span>
            ))}
        </span>
    );
}

/** What a member sees where a button would be: the plan is theirs already. */
function Status({ children }: { children: ReactNode }) {
    return (
        <p className={p.status}>
            <Tick className={p.tick} />
            {children}
        </p>
    );
}

/** The quieter of the two buttons, so Sensei Review stays the page's one primary action. */
function WorkshopsButton() {
    const { mode, join, busy } = useJoin();
    return (
        <Button
            variant='outlined'
            color='inherit'
            size='large'
            disabled={mode === 'loading' || busy}
            onClick={() => join('pricing', WORKSHOPS)}
            sx={{
                fontWeight: 600,
                fontSize: '1.15rem',
                minHeight: 52,
                px: 4,
                borderColor: 'rgba(255, 255, 255, 0.32)',
                transition:
                    'transform var(--d-press) var(--ease-out), border-color var(--d-fast) var(--ease-out), background-color var(--d-fast) var(--ease-out)',
                '&:hover': {
                    borderColor: 'rgba(255, 255, 255, 0.32)',
                    backgroundColor: 'transparent',
                },
                '@media (hover: hover) and (pointer: fine)': {
                    '&:hover': { borderColor: '#fff', backgroundColor: 'var(--tint)' },
                },
                '&:active': { transform: 'scale(0.96)' },
            }}
        >
            {PRICING.workshops.cta}
        </Button>
    );
}
