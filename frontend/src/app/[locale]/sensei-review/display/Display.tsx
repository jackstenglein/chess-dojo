'use client';

import { CSSProperties, ReactNode, useLayoutEffect, useRef } from 'react';
import s from './display.module.css';

/**
 * Renders children at a fixed design size and scales them to the container's width, so the
 * rebuilt UI stays sharp and keeps its proportions at any size. CSS sets the scale where the
 * browser can divide two lengths, so the picture is right in the first paint, before any
 * script runs. The effect below writes the same scale straight to the element for the other
 * browsers: resizing never renders React.
 */
export function Fit({
    width,
    height,
    children,
    className,
}: {
    width: number;
    height: number;
    children: ReactNode;
    className?: string;
}) {
    const outerRef = useRef<HTMLDivElement>(null);
    const innerRef = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const outer = outerRef.current;
        const inner = innerRef.current;
        if (!outer || !inner) {
            return;
        }
        const measure = () => {
            inner.style.transform = `scale(${outer.clientWidth / width || 1})`;
            // Not 'visible': a parent that is hidden for its entrance must still hide it.
            inner.style.visibility = 'inherit';
        };
        measure();
        if (typeof ResizeObserver === 'undefined') {
            return;
        }
        const observer = new ResizeObserver(measure);
        observer.observe(outer);
        return () => observer.disconnect();
    }, [width]);

    return (
        <div
            ref={outerRef}
            className={`${s.fit} ${className ?? ''}`}
            style={
                {
                    aspectRatio: `${width} / ${height}`,
                    '--fit-width': `${width}px`,
                } as CSSProperties
            }
        >
            <div ref={innerRef} className={s.fitInner} style={{ width, height }}>
                {children}
            </div>
        </div>
    );
}

/**
 * The hero object: a display with thin, even bezels and a slim stand, drawn in CSS, with no
 * logo. It arrives with its screen dimmed and turns on by itself (CSS, see `.screen`), so it
 * never shows as an empty outline. `overlay` is positioned over the screen area, so callouts
 * can use fractions of the screen as coordinates. `label` describes the screen in words.
 */
export function Display({
    label,
    children,
    overlay,
    className,
    style,
}: {
    label: string;
    children: ReactNode;
    overlay?: ReactNode;
    className?: string;
    style?: CSSProperties;
}) {
    return (
        <figure className={`${s.display} ${className ?? ''}`} style={style}>
            <figcaption className={s.srOnly}>{label}</figcaption>
            <div className={s.bezel}>
                <div className={s.screen}>{children}</div>
                {overlay && <div className={s.screenOverlay}>{overlay}</div>}
            </div>
            <div className={s.stand} aria-hidden>
                <i />
                <b />
            </div>
        </figure>
    );
}

/** A plain window for the small scenes: hairline frame, no monitor. */
export function Window({ children, className }: { children: ReactNode; className?: string }) {
    return <div className={`${s.window} ${className ?? ''}`}>{children}</div>;
}
