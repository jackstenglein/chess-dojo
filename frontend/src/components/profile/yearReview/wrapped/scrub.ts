'use client';

import { PointerEvent, useEffect, useRef } from 'react';

export interface SlideActions {
    /** The viewer touched the slide. It stops moving on by itself. */
    engage: () => void;
    /** A finger is down. The story waits and its chrome steps back. */
    hold: (held: boolean) => void;
    step: (direction: 'next' | 'back') => void;
    formatMinutes: (minutes: number) => string;
    /** The month slide's line, for any month's time. */
    monthLine: (time: string) => string;
}

/** `xy` picks the nearest part in both directions, for parts laid out in a grid. */
type ScrubAxis = 'x' | 'y' | 'xy';

interface Part {
    left: number;
    right: number;
    top: number;
    bottom: number;
}

interface ScrubSession {
    parts: Part[];
    x: number;
    y: number;
    lastX: number;
    lastY: number;
    at: number;
    active: boolean;
    timer: number;
}

/** A press shorter than this, without a drag, is a tap. */
const TAP_MS = 280;
const HOLD_MS = 220;
const DRAG_PX = 8;

function scrubParts(root: HTMLElement): Part[] {
    return Array.from(root.querySelectorAll<HTMLElement>('[data-scrub]'), (item) => {
        const rect = item.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
    });
}

function away(point: number, start: number, end: number): number {
    return point < start ? start - point : point > end ? point - end : 0;
}

function nearestPart(parts: Part[], axis: ScrubAxis, x: number, y: number): number {
    let best = 0;
    let bestDistance = Infinity;
    parts.forEach((part, index) => {
        const dx = axis === 'y' ? 0 : away(x, part.left, part.right);
        const dy = axis === 'x' ? 0 : away(y, part.top, part.bottom);
        const distance = Math.hypot(dx, dy);
        if (distance < bestDistance) {
            bestDistance = distance;
            best = index;
        }
    });
    return best;
}

/**
 * Lets a chart be read by dragging across it, without taking the story's taps away.
 * A quick tap still moves to the next or the previous slide. A drag or a held finger picks the
 * part under it. A mouse picks on hover. Parts are the children marked `data-scrub`.
 */
export function useScrub(
    axis: ScrubAxis,
    actions: SlideActions,
    pick: (index: number) => void,
    release: () => void,
) {
    const session = useRef<ScrubSession | null>(null);
    useEffect(
        () => () => {
            if (session.current) {
                window.clearTimeout(session.current.timer);
            }
        },
        [],
    );

    const end = (event: PointerEvent<HTMLElement>, cancelled: boolean) => {
        const current = session.current;
        if (!current) {
            return;
        }
        session.current = null;
        window.clearTimeout(current.timer);
        actions.hold(false);
        if (current.active) {
            release();
        } else if (!cancelled && Date.now() - current.at < TAP_MS) {
            const stage = event.currentTarget
                .closest('[data-testid="wrapped-stage"]')
                ?.getBoundingClientRect();
            const back = stage ? event.clientX < stage.left + stage.width * 0.3 : false;
            actions.step(back ? 'back' : 'next');
        }
    };

    return {
        onPointerDown: (event: PointerEvent<HTMLElement>) => {
            if (event.pointerType === 'mouse' && event.button !== 0) {
                return;
            }
            const root = event.currentTarget;
            root.setPointerCapture?.(event.pointerId);
            const current: ScrubSession = {
                // Taken once, so a part that moves under the finger does not change the reading.
                parts: scrubParts(root),
                x: event.clientX,
                y: event.clientY,
                lastX: event.clientX,
                lastY: event.clientY,
                at: Date.now(),
                active: false,
                timer: 0,
            };
            current.timer = window.setTimeout(() => {
                current.active = true;
                actions.engage();
                pick(nearestPart(current.parts, axis, current.lastX, current.lastY));
            }, HOLD_MS);
            session.current = current;
            actions.hold(true);
        },
        onPointerMove: (event: PointerEvent<HTMLElement>) => {
            const current = session.current;
            if (!current) {
                if (event.pointerType === 'mouse') {
                    pick(
                        nearestPart(
                            scrubParts(event.currentTarget),
                            axis,
                            event.clientX,
                            event.clientY,
                        ),
                    );
                }
                return;
            }
            current.lastX = event.clientX;
            current.lastY = event.clientY;
            if (
                !current.active &&
                Math.hypot(event.clientX - current.x, event.clientY - current.y) > DRAG_PX
            ) {
                window.clearTimeout(current.timer);
                current.active = true;
                actions.engage();
            }
            if (current.active) {
                pick(nearestPart(current.parts, axis, current.lastX, current.lastY));
            }
        },
        onPointerUp: (event: PointerEvent<HTMLElement>) => end(event, false),
        onPointerCancel: (event: PointerEvent<HTMLElement>) => end(event, true),
        onPointerLeave: (event: PointerEvent<HTMLElement>) => {
            if (!session.current && event.pointerType === 'mouse') {
                release();
            }
        },
    };
}

/** Above the story's tap zones, which sit over the rest of the slide. */
export const scrubSurface = {
    pointerEvents: 'auto',
    touchAction: 'none',
    cursor: 'pointer',
} as const;
