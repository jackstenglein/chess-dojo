'use client';

// The Fight card language shared by every section. See ../DESIGN.md.

import { anton, barlow, barlowCondensed } from '@/components/landing/fonts';
import { createContext, useContext } from 'react';
import { JOIN_CTA, MEMBER_NOTE, PageOffer, SENSEI_REVIEW, TEAM_AREA_HREF } from '../content';
import { useJoin } from '../join';

export const ORANGE = '#F7941F';
export const INK = '#17110C';
export const STOCK_BLACK = '#15110E';
export const NEWSPRINT = '#F2E9D8';
export const CREAM_DIM = '#CFC3AE';
/**
 * True when the visitor asked for reduced motion. The page flips it only after it has hydrated,
 * so the server and the first client render match; every entrance is then skipped on a fresh
 * mount, so nothing animates.
 */
export const StillContext = createContext(false);
export const useStill = () => useContext(StillContext);

/** Punch-in entrances: fast out, hard stop. */
export const PUNCH = [0.12, 1, 0.24, 1] as const;

export const DISPLAY = `${anton.style.fontFamily},Impact,sans-serif`;
export const CONDENSED = `${barlowCondensed.style.fontFamily},sans-serif`;
export const BODY = `${barlow.style.fontFamily},sans-serif`;

/** Paper grain: fractal noise tinted with ink, laid over a stock with multiply. */
export const grain = (alpha: number, seed: number) =>
    `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='420' height='420'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' seed='${seed}' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.09 0 0 0 0 0.06 0 0 0 0 0.04 0 0 0 ${alpha} 0'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>")`;

/** Page-wide rules: the root, the stocks, the wrap and the call to action. */
export const fightCardCss = `
.fc { background:${ORANGE}; color:${INK}; font-family:${BODY}; overflow:clip; }
.fc ::selection { background:${INK}; color:${ORANGE}; }
.fc :focus-visible { outline:3px solid currentColor; outline-offset:3px; }
.fc-news { position:relative; background:${NEWSPRINT}; color:${INK}; }
.fc-news:after { content:''; position:absolute; inset:0; background-image:${grain(0.22, 23)}; mix-blend-mode:multiply; pointer-events:none; }
.fc-sheet { position:relative; background:${ORANGE}; color:${INK}; }
.fc-sheet:after { content:''; position:absolute; inset:0; background-image:${grain(0.28, 4)}; mix-blend-mode:multiply; pointer-events:none; }
.fc-black { position:relative; background:${STOCK_BLACK}; color:${NEWSPRINT}; }
.fc-black:after { content:''; position:absolute; inset:0; background-image:${grain(0.5, 11)}; mix-blend-mode:screen; opacity:.12; pointer-events:none; }
.fc-wrap { position:relative; z-index:1; max-width:1440px; margin:0 auto; padding:0 18px; }

.fc-btn { display:inline-flex; align-items:center; justify-content:center; gap:12px; min-height:56px; border:0; border-radius:0; cursor:pointer; background:${INK}; color:${NEWSPRINT}; text-decoration:none; padding:16px 26px; font-family:${CONDENSED}; font-weight:600; font-size:22px; letter-spacing:.04em; text-transform:uppercase; transition:background .2s, color .2s; }
.fc-btn:hover { background:${NEWSPRINT}; color:${INK}; }
.fc-btn:disabled { cursor:progress; opacity:.7; }
.fc-btn svg { flex:none; transition:transform .25s cubic-bezier(.16,1,.3,1); }
.fc-btn:hover svg { transform:translateX(4px); }
.fc-black .fc-btn { background:${ORANGE}; color:${INK}; }
.fc-black .fc-btn:hover { background:${NEWSPRINT}; }
.fc-link { display:inline-flex; align-items:center; gap:10px; color:inherit; text-decoration:none; font-family:${CONDENSED}; font-weight:600; font-size:19px; letter-spacing:.06em; text-transform:uppercase; border-bottom:2px solid currentColor; padding-bottom:3px; }
.fc-member { display:flex; flex-direction:column; gap:10px; }
.fc-member p { margin:0; font-family:${CONDENSED}; font-weight:600; font-size:22px; text-transform:uppercase; letter-spacing:.02em; }

@media (min-width: 900px) { .fc-wrap { padding:0 40px; } }
@media (prefers-reduced-motion: reduce) { .fc * { transition:none !important; } }
`;

export function Diamond() {
    return (
        <svg width='9' height='9' viewBox='0 0 10 10' aria-hidden>
            <path d='M5 0 L10 5 L5 10 L0 5 Z' fill='currentColor' />
        </svg>
    );
}

export function Arrow() {
    return (
        <svg width='22' height='14' viewBox='0 0 22 14' aria-hidden>
            <path
                d='M0 7 H19 M13 1 L19 7 L13 13'
                fill='none'
                stroke='currentColor'
                strokeWidth='2.4'
            />
        </svg>
    );
}

export function PlayTriangle() {
    return (
        <svg width='14' height='16' viewBox='0 0 14 16' aria-hidden>
            <path d='M1 1 L13 8 L1 15 Z' fill='currentColor' />
        </svg>
    );
}

/**
 * The page's one call to action. A Sensei Review member sees where their team is instead,
 * and the button waits while the login state loads.
 */
export function JoinButton({
    from,
    offer = SENSEI_REVIEW,
    label = JOIN_CTA,
}: {
    from: string;
    offer?: PageOffer;
    label?: string;
}) {
    const { mode, join, busy, interval } = useJoin();

    if (mode === 'current' && offer.tier === SENSEI_REVIEW.tier) {
        return (
            <div className='fc-member'>
                <p>{MEMBER_NOTE.title}</p>
                <a className='fc-link' href={TEAM_AREA_HREF}>
                    {MEMBER_NOTE.link}
                </a>
            </div>
        );
    }

    return (
        <button
            type='button'
            className='fc-btn'
            data-testid='join-sensei-review'
            disabled={mode === 'loading' || busy}
            aria-busy={busy || undefined}
            onClick={() => join(offer, interval, from)}
        >
            {label}
            <Arrow />
        </button>
    );
}
