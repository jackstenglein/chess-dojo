'use client';

// A thin bar that keeps "Join Sensei Review" on screen once the hero's button is gone.
// It steps aside while the pricing cards or the final call to action are on screen, and from
// the final call to action down, so it never sits over the cards, the closing CTA or the footer.

import { useEffect, useState } from 'react';
import {
    FINAL_CTA_ELEMENT_ID,
    JOIN_CTA,
    JOIN_ELEMENT_ID,
    PRICING_ELEMENT_ID,
    SENSEI_REVIEW,
    STICKY_BAR,
} from '../content';
import { useJoin } from '../join';
import { Arrow, CONDENSED, Diamond, INK, NEWSPRINT, ORANGE, STOCK_BLACK } from './fightCard';

const css = `
.fc-stick { position:fixed; left:0; right:0; bottom:0; z-index:1000; background:${STOCK_BLACK}; color:${NEWSPRINT}; border-top:3px solid ${ORANGE}; transform:translateY(0); transition:transform .3s cubic-bezier(.12,1,.24,1); padding-bottom:env(safe-area-inset-bottom); }
.fc-stick[aria-hidden='true'] { transform:translateY(110%); pointer-events:none; }
.fc-stick-in { display:flex; align-items:center; justify-content:space-between; gap:12px; max-width:1440px; margin:0 auto; padding:6px 6px 6px 18px; }
.fc-stick-bill { display:flex; align-items:center; gap:10px; margin:0; min-width:0; font-family:${CONDENSED}; font-weight:600; font-size:16px; letter-spacing:.12em; text-transform:uppercase; white-space:nowrap; }
.fc-stick-bill svg { color:${ORANGE}; }
.fc-stick-yr { display:none; color:#CFC3AE; }
.fc-stick .fc-btn { min-height:48px; padding:10px 18px; font-size:19px; background:${ORANGE}; color:${INK}; }
.fc-stick .fc-btn:hover { background:${NEWSPRINT}; }
@media (min-width: 900px) {
  .fc-stick-in { justify-content:center; gap:28px; padding:6px 40px; }
  .fc-stick-bill { font-size:18px; gap:14px; }
  .fc-stick-yr { display:inline; }
}
`;

type Where = 'above' | 'in' | 'below';

function where(entry: IntersectionObserverEntry): Where {
    if (entry.isIntersecting) {
        return 'in';
    }
    return entry.boundingClientRect.top < 0 ? 'above' : 'below';
}

/** Where each watched part of the page sits relative to the screen. */
function usePlacement(ids: string[]): Record<string, Where> {
    const [placement, setPlacement] = useState<Record<string, Where>>({});
    const key = ids.join(' ');

    useEffect(() => {
        const observer = new IntersectionObserver((entries) =>
            setPlacement((prev) => {
                const next = { ...prev };
                for (const entry of entries) {
                    next[entry.target.id] = where(entry);
                }
                return next;
            }),
        );
        for (const id of key.split(' ')) {
            const element = document.getElementById(id);
            if (element) {
                observer.observe(element);
            }
        }
        return () => observer.disconnect();
    }, [key]);

    return placement;
}

export function StickyOfferBar() {
    const { mode, interval, join, busy } = useJoin();
    const placement = usePlacement([JOIN_ELEMENT_ID, PRICING_ELEMENT_ID, FINAL_CTA_ELEMENT_ID]);

    const pastHero = placement[JOIN_ELEMENT_ID] === 'above';
    const atPricing = placement[PRICING_ELEMENT_ID] === 'in';
    const final = placement[FINAL_CTA_ELEMENT_ID];
    const atEnd = final === 'in' || final === 'above';
    const shown = pastHero && !atPricing && !atEnd;

    if (mode === 'current') {
        return null;
    }

    const price = SENSEI_REVIEW.price[interval];

    return (
        <aside
            className='fc-stick'
            aria-label={STICKY_BAR.label}
            aria-hidden={!shown}
            inert={!shown}
        >
            <style>{css}</style>
            <div className='fc-stick-in'>
                <p className='fc-stick-bill'>
                    {STICKY_BAR.name}
                    <Diamond />
                    <span>
                        ${price}/mo
                        {interval === 'year' && <span className='fc-stick-yr'> billed yearly</span>}
                    </span>
                </p>
                <button
                    type='button'
                    className='fc-btn'
                    aria-label={JOIN_CTA}
                    disabled={mode === 'loading' || busy}
                    onClick={() => join(SENSEI_REVIEW, interval, 'sticky-bar')}
                >
                    {STICKY_BAR.cta}
                    <Arrow />
                </button>
            </div>
        </aside>
    );
}
