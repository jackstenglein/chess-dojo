'use client';

/**
 * The page's own motion module. No animation library: Web Animations API, CSS transitions,
 * IntersectionObserver and one scroll-progress hook, with one set of easings and durations.
 *
 * Rules for every section:
 * - The resting state is the visible, finished one. Motion is added on top of it.
 * - One thing moves at a time, and it explains something.
 * - Under reduced motion every animation shows its end state at once. CSS transitions and
 *   keyframes are switched off by the page root; in script, check `useReducedMotion()`.
 */
import { RefObject, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { EASE_OUT } from '../class/sections/shared';

/** Base curve, shared with /class: an exponential ease-out. */
export const EASE = EASE_OUT;
/** For things that travel between two resting places. No section uses it yet. */
export const EASE_IN_OUT = 'cubic-bezier(0.65, 0, 0.35, 1)';

/**
 * The strong curves (ticket 13). The built-in CSS easings are too weak for this page.
 * - `out`: anything that enters or answers the pointer: presses, hovers, reveals.
 * - `inOut`: something already on screen that moves or morphs to a new place.
 * - `drawer`: a panel, sheet or drawer sliding in (the iOS curve).
 * Never ease-in: it waits at the moment the visitor is watching.
 */
export const EASES = {
    out: 'cubic-bezier(0.23, 1, 0.32, 1)',
    inOut: 'cubic-bezier(0.77, 0, 0.175, 1)',
    drawer: 'cubic-bezier(0.32, 0.72, 0, 1)',
} as const;

/**
 * Durations in milliseconds. UI feedback (press, hover, a toggle) stays under 300 ms. Only
 * `slow` and `show` are longer, and only for moments that explain something.
 */
export const DUR = {
    /** A press: the 0.96 scale of every pressable element. */
    press: 160,
    /** Small state changes: a highlight, a tick. */
    fast: 180,
    /** One piece moving on the board. */
    move: 240,
    /** Text and panels entering. */
    base: 520,
    /** The display rising, the screen turning on. */
    slow: 900,
    /**
     * A showpiece: a scroll moment that explains something (a list lighting up item by item,
     * a picture changing with the step). 500 to 900 ms is the range; this is its middle.
     */
    show: 720,
} as const;

/**
 * The pace of the hero's opening (ticket 14), in milliseconds: ticket 12's sequence, played
 * about 1.6 times slower. The first parts start no later than they did (the eyebrow at once,
 * the H1 70 ms later, the display a little sooner). Every gap after them and every duration
 * is longer. The stylesheets read these as `--hero-*`; `useHeroSequence` reads the last five.
 */
export const HERO_PACE = {
    /** The H1 follows the eyebrow by this much, as before. */
    lead: 70,
    /** The gap between the later text parts: the lede, the buttons, the proof line. */
    gap: 120,
    /** One text part rising. */
    rise: 860,
    /** The H1 stroke: when it starts and how long it draws. */
    strokeAt: 650,
    stroke: 1500,
    /**
     * The display: when it starts and how long it takes to arrive. It started at
     * 350 ms before; 250 keeps the board, the largest paint, inside 800 ms on a
     * busy machine.
     */
    displayAt: 250,
    arrive: 1500,
    /** The screen turning on. */
    screenAt: 1400,
    screen: 1500,
    /** A callout's leader line drawing, and its words fading in behind it. */
    line: 700,
    /** After the display is in view, the clip is asked to play this much later. */
    settle: 1500,
    /** The clip starts here (in seconds), so the moves end before Jesse's "And then here". */
    clipStart: 1.6,
    /** The first move, after the clip starts, and the step between two moves. */
    firstMove: 650,
    move: 105,
    /** The three lines, after the mistake is marked. */
    lines: [1500, 2550, 3600],
} as const;

const heroPaceVars: Record<string, string> = {
    '--hero-lead': `${HERO_PACE.lead}ms`,
    '--hero-gap': `${HERO_PACE.gap}ms`,
    '--hero-rise': `${HERO_PACE.rise}ms`,
    '--hero-stroke-at': `${HERO_PACE.strokeAt}ms`,
    '--hero-stroke': `${HERO_PACE.stroke}ms`,
    '--hero-display-at': `${HERO_PACE.displayAt}ms`,
    '--hero-arrive': `${HERO_PACE.arrive}ms`,
    '--hero-screen-at': `${HERO_PACE.screenAt}ms`,
    '--hero-screen': `${HERO_PACE.screen}ms`,
    '--hero-line': `${HERO_PACE.line}ms`,
};

/** The tokens as CSS custom properties, set once on the page root. */
export const motionVars: Record<string, string> = {
    ...heroPaceVars,
    '--ease': EASE,
    '--ease-io': EASE_IN_OUT,
    '--ease-out': EASES.out,
    '--ease-in-out': EASES.inOut,
    '--ease-drawer': EASES.drawer,
    '--d-press': `${DUR.press}ms`,
    '--d-fast': `${DUR.fast}ms`,
    '--d-move': `${DUR.move}ms`,
    '--d-base': `${DUR.base}ms`,
    '--d-slow': `${DUR.slow}ms`,
    '--d-show': `${DUR.show}ms`,
};

export const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

/** 0 before `from`, 1 after `to`, eased in between (smoothstep). */
export function range(value: number, from: number, to: number) {
    const t = clamp((value - from) / (to - from));
    return t * t * (3 - 2 * t);
}

/**
 * Whether a media query matches. `undefined` on the server and while the page hydrates, so a
 * layout that depends on it can wait instead of flashing the wrong one.
 */
export function useMedia(query: string): boolean | undefined {
    const subscribe = useMemo(
        () => (onChange: () => void) => {
            const media = window.matchMedia(query);
            media.addEventListener('change', onChange);
            return () => media.removeEventListener('change', onChange);
        },
        [query],
    );
    return useSyncExternalStore<boolean | undefined>(
        subscribe,
        () => window.matchMedia(query).matches,
        () => undefined,
    );
}

export function useReducedMotion(): boolean | undefined {
    return useMedia(REDUCED_MOTION);
}

/** True once the element has entered the viewport (and stays true with `once`). */
export function useInView<T extends Element>({
    once = true,
    threshold = 0.35,
    rootMargin = '0px',
}: { once?: boolean; threshold?: number; rootMargin?: string } = {}) {
    const ref = useRef<T>(null);
    const [inView, setInView] = useState(false);

    useEffect(() => {
        const element = ref.current;
        if (!element) {
            return;
        }
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setInView(true);
                    if (once) {
                        observer.disconnect();
                    }
                } else if (!once) {
                    setInView(false);
                }
            },
            { threshold, rootMargin },
        );
        observer.observe(element);
        return () => observer.disconnect();
    }, [once, threshold, rootMargin]);

    return [ref, inView] as const;
}

export interface ScrollInfo {
    /** 0 when the element's top reaches the top of the viewport, 1 when its bottom reaches the bottom. */
    progress: number;
    /** 0 when the element's top is at the bottom of the viewport, 1 when it reaches the top. */
    enter: number;
    viewportHeight: number;
    viewportWidth: number;
}

/**
 * Calls `onScroll` with the element's scroll progress, at most once per frame, and once on
 * mount. The callback writes CSS variables or sets state only when a value changes, so
 * scrolling never renders React once per frame.
 */
export function useScrollProgress<T extends HTMLElement>(
    ref: RefObject<T | null>,
    onScroll: (info: ScrollInfo, element: T) => void,
    enabled = true,
) {
    const latest = useRef(onScroll);
    useEffect(() => {
        latest.current = onScroll;
    });

    useEffect(() => {
        const element = ref.current;
        if (!element || !enabled) {
            return;
        }
        let frame = 0;
        const measure = () => {
            frame = 0;
            const rect = element.getBoundingClientRect();
            const viewportHeight = window.innerHeight;
            const travel = Math.max(1, rect.height - viewportHeight);
            latest.current(
                {
                    progress: clamp(-rect.top / travel),
                    enter: clamp(1 - rect.top / viewportHeight),
                    viewportHeight,
                    viewportWidth: window.innerWidth,
                },
                element,
            );
        };
        const schedule = () => {
            if (!frame) {
                frame = requestAnimationFrame(measure);
            }
        };
        schedule();
        window.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', schedule);
        return () => {
            window.removeEventListener('scroll', schedule);
            window.removeEventListener('resize', schedule);
            cancelAnimationFrame(frame);
        };
    }, [ref, enabled]);
}

function prefersReducedMotion() {
    return typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION).matches;
}

/**
 * Plays a WAAPI animation towards the element's resting state. It does nothing under reduced
 * motion or where the API is missing, which leaves the element in its finished state.
 */
export function animateIn(
    element: Element | null,
    from: Keyframe,
    { duration = DUR.base, delay = 0, easing = EASE }: KeyframeAnimationOptions = {},
) {
    if (!element || typeof element.animate !== 'function' || prefersReducedMotion()) {
        return;
    }
    element.animate([from, {}], { duration, delay, easing, fill: 'backwards' });
}

/** The site's promo banners, under the navbar's menu row (TopBanners). */
const BANNERS = '[data-testid="top-banners"]';
/** The height of those banners, for the page root (see `.root`). */
const BANNER_ROOM = '--banner-room';

/**
 * The site's promo banners load after the page and push its sections down (the page root
 * makes the room, see `.root`). This turns that push into one glide. The moment the banners
 * change height, before the browser draws it, the element is held where it was and then
 * travels to its new place, so the layout moves once and nothing on screen jumps.
 *
 * Give it the id of a section at the top of the page, one with no `position: fixed` content:
 * the section keeps a transform after its first glide. It glides only at the top of the
 * page. Further down, the browser's scroll anchoring already keeps the view still. Under
 * reduced motion the section moves at once.
 */
export function useBannerGlide(sectionId: string) {
    useEffect(() => {
        const banners = document.querySelector<HTMLElement>(BANNERS);
        if (!banners || typeof MutationObserver === 'undefined') {
            return;
        }
        const root = document.documentElement;
        let height = banners.offsetHeight;
        root.style.setProperty(BANNER_ROOM, `${height}px`);
        let glide: Animation | undefined;

        const sync = () => {
            const next = banners.offsetHeight;
            const pushed = next - height;
            if (pushed === 0) {
                return;
            }
            height = next;
            root.style.setProperty(BANNER_ROOM, `${next}px`);
            const element = document.getElementById(sectionId);
            if (
                window.scrollY >= 1 ||
                !element ||
                typeof element.animate !== 'function' ||
                prefersReducedMotion()
            ) {
                return;
            }
            glide?.cancel();
            // It ends on an explicit zero and keeps it, so the browser sees one steady
            // transform from here on and reports no shift when the glide is over.
            glide = element.animate(
                [{ transform: `translateY(${-pushed}px)` }, { transform: 'translateY(0)' }],
                { duration: DUR.base, easing: EASE, fill: 'both' },
            );
        };

        // A banner that renders or closes is caught here, before the next frame. A banner
        // that only changes height (its text wraps on a narrower window) is caught below.
        const renders = new MutationObserver(sync);
        renders.observe(banners, { childList: true, subtree: true });
        const resizes =
            typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(sync);
        resizes?.observe(banners);
        return () => {
            renders.disconnect();
            resizes?.disconnect();
            glide?.cancel();
            root.style.removeProperty(BANNER_ROOM);
        };
    }, [sectionId]);
}

/** The one shared, quiet rise for text and panels. */
export function rise(element: Element | null, delay = 0, distance = 18) {
    animateIn(
        element,
        { opacity: 0, transform: `translateY(${distance}px)` },
        { duration: DUR.base + 180, delay },
    );
}

/** Rises once, the first time the element is in view. Put the ref on the element. */
export function useRise<T extends HTMLElement>(delay = 0, threshold = 0.3) {
    const [ref, inView] = useInView<T>({ threshold });
    const done = useRef(false);
    useEffect(() => {
        if (inView && !done.current) {
            done.current = true;
            rise(ref.current, delay);
        }
    }, [inView, delay, ref]);
    return ref;
}

/**
 * The pause before each chunk of a reveal, after the one before it: 80 ms for the first gap,
 * shrinking towards 30 ms, so a long list does not trickle and the rhythm is never even.
 */
export function chunkDelay(index: number) {
    let delay = 0;
    for (let i = 0; i < index; i++) {
        delay += 30 + 50 * 0.7 ** i;
    }
    return Math.round(delay);
}

/** How a chunk arrives. Every one ends on the chunk's own resting state. */
const REVEALS = {
    /** Fades in and rises 16 px. The default for text, cards and rows. */
    rise: { opacity: 0, translate: '0 16px' },
    /** Fades in where it is. For things that must not move: numbers, lines in a table. */
    fade: { opacity: 0 },
    /** Comes into focus: fades, rises 8 px and loses an 8 px blur. For a picture or a quote. */
    focus: { opacity: 0, translate: '0 8px', filter: 'blur(8px)' },
    /** Uncovered from the bottom edge up. For portraits and pictures. */
    clip: { clipPath: 'inset(0 0 100% 0)' },
} satisfies Record<string, Keyframe>;

export type RevealStyle = keyof typeof REVEALS;

/**
 * One entrance for a container: its chunks (descendants with a `data-chunk` attribute, in
 * document order) arrive one after another the first time it scrolls into view. Put the ref on
 * the container.
 *
 * - Runs once. A container already on screen or above it when the page loads is left alone,
 *   so nothing the visitor has seen disappears.
 * - Never blocks input: chunks are clickable while they arrive.
 * - Under reduced motion, or without script, nothing is hidden and nothing moves.
 * - The container goes `data-reveal='armed'` (chunks hidden, see page.module.css) and then
 *   `'on'`. A section can hang its own CSS transitions off those two states, with
 *   `--chunk-delay` (set on each chunk) as the delay, for parts a keyframe cannot reach, such
 *   as a tick drawing in.
 * - `style` picks the arrival (`rise` by default). A chunk can pick its own with
 *   `data-chunk='clip'`, `'focus'` or `'fade'`.
 * - `onReveal` runs once, when the entrance starts.
 *
 * Uses the `translate` property, not `transform`, so a chunk keeps its own transforms.
 */
export function useReveal<T extends HTMLElement>({
    style = 'rise',
    duration = DUR.base,
    delay = 0,
    threshold = 0.2,
    onReveal,
}: {
    style?: RevealStyle;
    duration?: number;
    delay?: number;
    threshold?: number;
    onReveal?: () => void;
} = {}) {
    const ref = useRef<T>(null);
    const latest = useRef(onReveal);
    const done = useRef(false);
    useEffect(() => {
        latest.current = onReveal;
    });

    useEffect(() => {
        const container = ref.current;
        if (
            !container ||
            done.current ||
            prefersReducedMotion() ||
            typeof IntersectionObserver === 'undefined' ||
            // Only what is still below the fold waits for the visitor.
            container.getBoundingClientRect().top < window.innerHeight
        ) {
            return;
        }
        const chunks = Array.from(container.querySelectorAll<HTMLElement>('[data-chunk]'));
        chunks.forEach((chunk, index) => {
            chunk.style.setProperty('--chunk-delay', `${delay + chunkDelay(index)}ms`);
        });
        container.dataset.reveal = 'armed';

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (!entry.isIntersecting) {
                    return;
                }
                observer.disconnect();
                done.current = true;
                chunks.forEach((chunk, index) => {
                    const own = chunk.dataset.chunk as RevealStyle | '';
                    const from = REVEALS[own && own in REVEALS ? own : style];
                    chunk.animate?.([from, {}], {
                        duration,
                        delay: delay + chunkDelay(index),
                        easing: EASES.out,
                        fill: 'backwards',
                    });
                });
                // In the same task as the animations, so no frame shows a chunk unhidden.
                container.dataset.reveal = 'on';
                latest.current?.();
            },
            { threshold },
        );
        observer.observe(container);
        return () => {
            observer.disconnect();
            if (!done.current) {
                delete container.dataset.reveal;
            }
        };
    }, [style, duration, delay, threshold]);

    return ref;
}
