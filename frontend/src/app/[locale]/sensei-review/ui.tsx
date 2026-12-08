'use client';

/**
 * The pieces every section shares: the section frame with its ground and anchor, the heading,
 * the join button, the "Watch a full review" button and the "Example" chip.
 */
import { Link } from '@/components/navigation/Link';
import { Button } from '@mui/material';
import { ReactNode } from 'react';
import { CtaLocation } from './analytics';
import { EXAMPLE_LABEL, JOIN_CTA, MEMBER, PageOffer, WATCH_CTA } from './content/shared';
import { IconPlay } from './display/icons';
import { useJoin } from './join';
import s from './page.module.css';
import { useSampleGate } from './sections/sampleReview/sampleGate';

/**
 * The ground of a section. Since ticket 13 every section is on the one black ground; raised is
 * a surface for cards and panels (`s.panel`), never a section's ground.
 */
export type Ground = 'ink';

/** What the page passes to every section. */
export interface SectionProps {
    ground: Ground;
}

export const titleId = (id: string) => `${id}-title`;

/**
 * A page section: a landmark named by its heading, on the black ground, with the anchor
 * id the nav and the buttons scroll to. Put a `<SectionHeading id={id}>` inside it, or any
 * heading with `id={titleId(id)}`.
 */
export function Section({
    id,
    ground,
    className,
    bare = false,
    edge = false,
    children,
}: {
    id: string;
    ground: Ground;
    className?: string;
    /** No padding and no container: the section lays itself out edge to edge. */
    bare?: boolean;
    /** A hairline at the top, across the container, for a section that needs an edge. */
    edge?: boolean;
    children: ReactNode;
}) {
    return (
        <section
            id={id}
            aria-labelledby={titleId(id)}
            data-ground={ground}
            data-edge={edge || undefined}
            className={`${bare ? s.bare : s.section} ${className ?? ''}`}
        >
            {bare ? children : <div className={s.container}>{children}</div>}
        </section>
    );
}

export function SectionHeading({
    id,
    title,
    intro,
    align = 'start',
}: {
    /** The section's anchor id. */
    id: string;
    title: string;
    intro?: string;
    align?: 'start' | 'center';
}) {
    return (
        <div className={s.heading} data-align={align}>
            <h2 id={titleId(id)} className={s.h2}>
                {title}
            </h2>
            {intro && <p className={s.h2Sub}>{intro}</p>}
        </div>
    );
}

/**
 * The page's one primary button. It does the right thing for the visitor: sign up first,
 * check out, upgrade, or manage a plan billed outside Stripe. It waits while the login state
 * loads (disabled, in its final look), and a member already on Sensei Review gets a note and a
 * link to their team instead.
 */
export function JoinButton({
    location,
    offer,
    label = JOIN_CTA,
    size = 'large',
    fullWidth = false,
}: {
    /** Names this button in analytics. */
    location: CtaLocation;
    /** Sensei Review unless the pricing section sells Workshops. */
    offer?: PageOffer;
    label?: string;
    size?: 'medium' | 'large';
    fullWidth?: boolean;
}) {
    const { mode, join, busy } = useJoin();
    const waiting = mode === 'loading';

    if (mode === 'current' && !offer) {
        return (
            <p className={s.member}>
                {MEMBER.note}
                <Link href={MEMBER.href} className={s.link}>
                    {MEMBER.link}
                </Link>
            </p>
        );
    }
    return (
        <Button
            variant='contained'
            color='dojoOrange'
            size={size}
            fullWidth={fullWidth}
            disabled={waiting || busy}
            onClick={() => join(location, offer)}
            endIcon={<IconArrow />}
            sx={{
                fontWeight: 600,
                fontSize: size === 'large' ? '1.15rem' : '1.05rem',
                minHeight: size === 'large' ? 52 : 44,
                px: size === 'large' ? 4 : 3,
                // Press: 0.96 over 160 ms, the strong ease-out. Colour keeps MUI's own timing.
                transition:
                    'transform var(--d-press) var(--ease-out), background-color var(--d-fast) var(--ease)',
                '&:active': { transform: 'scale(0.96)' },
                '& .MuiButton-endIcon': {
                    ml: 0.75,
                    transition: 'translate var(--d-fast) var(--ease-out)',
                },
                // Pointer only: the arrow leans towards where the button goes.
                '@media (hover: hover) and (pointer: fine)': {
                    '&:hover .MuiButton-endIcon': { translate: '3px 0' },
                },
                // While the login state loads the button waits, but it already looks like
                // itself: no grey flash in the first paint.
                ...(waiting && {
                    '&.Mui-disabled': {
                        bgcolor: 'dojoOrange.main',
                        color: 'dojoOrange.contrastText',
                    },
                }),
            }}
        >
            {label}
        </Button>
    );
}

/** The join button's arrow. Stroke 2, to sit with the label's semibold. */
function IconArrow() {
    return (
        <svg
            viewBox='0 0 16 16'
            width='16'
            height='16'
            fill='none'
            stroke='currentColor'
            strokeWidth={2}
            strokeLinecap='round'
            strokeLinejoin='round'
            aria-hidden
        >
            <path d='M3 8h9.5M8.5 3.5 13 8l-4.5 4.5' />
        </svg>
    );
}

/** "Watch a full review": takes the visitor to the sample review. */
export function WatchButton({ location }: { location: CtaLocation }) {
    const { watch } = useSampleGate();
    return (
        <button type='button' className={s.watch} onClick={() => watch(location)}>
            <i aria-hidden>
                <IconPlay />
            </i>
            <span>{WATCH_CTA}</span>
        </button>
    );
}

/**
 * A tick in a colour: a line in a list of what is included. `accent` is a palette variable
 * (`kindVar('workshop')`); without one the tick is white. Stroke 2 beside semibold text, 1.75
 * beside body text. Draws itself in a reveal (see `useReveal`): the path has `pathLength={1}`,
 * so a section can animate `stroke-dashoffset` from 1 to 0.
 */
export function Tick({ accent, className }: { accent?: string; className?: string }) {
    return (
        <svg
            viewBox='0 0 16 16'
            width='16'
            height='16'
            fill='none'
            stroke={accent ?? 'currentColor'}
            strokeWidth={1.75}
            strokeLinecap='round'
            strokeLinejoin='round'
            className={className}
            aria-hidden
        >
            <path d='M3 8.5 6.5 12 13 4.5' pathLength={1} strokeDasharray={1} />
        </svg>
    );
}

/** Marks a figure whose names and numbers are made up. */
export function ExampleChip({ className }: { className?: string }) {
    return <em className={`${s.example} ${className ?? ''}`}>{EXAMPLE_LABEL}</em>;
}
