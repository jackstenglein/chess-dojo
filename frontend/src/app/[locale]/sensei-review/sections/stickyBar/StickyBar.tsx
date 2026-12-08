'use client';

import { Button } from '@mui/material';
import { useEffect, useId, useRef, useState } from 'react';
import { ANCHORS } from '../../content/shared';
import { STICKY_BAR } from '../../content/stickyBar';
import { useJoin } from '../../join';
import { useOpeningLayout } from '../hero/openingLayout';
import b from './stickyBar.module.css';

/** Sections that keep the bar away while they are on screen. */
const IN_THE_WAY = [ANCHORS.hero, ANCHORS.howItWorks, ANCHORS.pricing, ANCHORS.finalCta];

/**
 * True once the visitor is past the hero, except where the page already shows the offer: the
 * pricing section, and the final call to join with everything under it.
 *
 * On a wide screen the hero's display stays pinned through How it works and fills the window,
 * so there the bar also waits for those steps to pass.
 */
function useBarShown() {
    const pinned = useOpeningLayout().layout === 'pinned';
    const [blocking, setBlocking] = useState<ReadonlySet<string>>(new Set([ANCHORS.hero]));

    useEffect(() => {
        const onChange: IntersectionObserverCallback = (entries) =>
            setBlocking((before) => {
                const after = new Set(before);
                for (const { target, isIntersecting } of entries) {
                    if (isIntersecting) {
                        after.add(target.id);
                    } else {
                        after.delete(target.id);
                    }
                }
                return after;
            });
        const onScreen = new IntersectionObserver(onChange);
        // Reaching far above the viewport, so the last section still counts once it is passed
        // and the bar never covers the footer.
        const reached = new IntersectionObserver(onChange, { rootMargin: '100000px 0px 0px 0px' });
        for (const id of IN_THE_WAY) {
            const section = document.getElementById(id);
            if (section) {
                (id === ANCHORS.finalCta ? reached : onScreen).observe(section);
            }
        }
        return () => {
            onScreen.disconnect();
            reached.disconnect();
        };
    }, []);

    return [...blocking].every((id) => id === ANCHORS.howItWorks && !pinned);
}

/**
 * The sticky offer bar: a small raised bar that floats above the bottom edge, away from the
 * promo banners under the navbar. It buys at the interval picked in the pricing section, and
 * it steps aside wherever the page already shows the offer, so it never covers a price line.
 */
export function StickyBar() {
    const { mode, join, busy } = useJoin();
    const waiting = mode === 'loading';
    const shown = useBarShown();
    const lineId = useId();
    const bar = useRef<HTMLElement>(null);

    // Keeps a focused control from scrolling to rest under the bar.
    useEffect(() => {
        if (!shown || !bar.current) {
            return;
        }
        const root = document.documentElement;
        root.style.scrollPaddingBottom = `${bar.current.offsetHeight}px`;
        return () => {
            root.style.scrollPaddingBottom = '';
        };
    }, [shown]);

    // A Sensei Review member has nothing to buy.
    if (mode === 'current') {
        return null;
    }
    return (
        <aside
            ref={bar}
            className={b.bar}
            data-on={shown}
            aria-labelledby={lineId}
            aria-hidden={!shown}
            inert={!shown}
        >
            <div className={b.inner}>
                <p id={lineId} className={b.line}>
                    {STICKY_BAR.line}
                </p>
                <Button
                    variant='contained'
                    color='dojoOrange'
                    disabled={waiting || busy}
                    onClick={() => join('sticky-bar')}
                    className={b.cta}
                    sx={{
                        flex: 'none',
                        gap: 1,
                        fontWeight: 600,
                        fontSize: '1.05rem',
                        minHeight: 44,
                        px: 3,
                        transition:
                            'transform var(--d-press) var(--ease-out), background-color var(--d-fast) var(--ease)',
                        '&:active': { transform: 'scale(0.96)' },
                        // While the login state loads the button waits, but it already looks
                        // like itself, as every JoinButton does: never a grey button.
                        ...(waiting && {
                            '&.Mui-disabled': {
                                bgcolor: 'dojoOrange.main',
                                color: 'dojoOrange.contrastText',
                            },
                        }),
                    }}
                >
                    {/* Phones show the short label; the button keeps its full name. */}
                    <span className={b.full}>{STICKY_BAR.cta}</span>
                    <span className={b.short} aria-hidden>
                        {STICKY_BAR.ctaPhone}
                    </span>
                    <svg
                        className={b.arrow}
                        viewBox='0 0 24 24'
                        fill='none'
                        stroke='currentColor'
                        strokeWidth={2}
                        strokeLinecap='round'
                        strokeLinejoin='round'
                        aria-hidden
                    >
                        <path d='M4.5 12h15m-5.8-5.8 5.8 5.8-5.8 5.8' />
                    </svg>
                </Button>
            </div>
        </aside>
    );
}
