'use client';

import mockImage from '@/components/landing/features-mock.webp';
import Image from 'next/image';
import { CSSProperties, Fragment, Ref, useEffect, useRef, useState } from 'react';
import { CLASS_TILES, INCLUDED, LIBRARY_TILES, PictureKey } from '../../content/included';
import {
    animateIn,
    clamp,
    DUR,
    EASES,
    REDUCED_MOTION,
    useInView,
    useMedia,
    useReducedMotion,
    useScrollProgress,
} from '../../motion';
import s from '../../page.module.css';
import { accent, kindVar } from '../../palette';
import { Section, SectionHeading, SectionProps, Tick } from '../../ui';
import c from './included.module.css';

/** From this width one sticky picture stands beside the lines. Keep in step with the CSS. */
const WIDE = '(min-width: 1000px)';

/** The groups with the position of their first line among all the lines. */
const GROUPS = INCLUDED.groups.map((group, index) => ({
    ...group,
    first: INCLUDED.groups
        .slice(0, index)
        .reduce((count, before) => count + before.items.length, 0),
}));

const PICTURES = GROUPS.flatMap((group) => group.items.map((item) => item.picture));

/**
 * The training plan picture and its three close-ups, in the order of their lines. On a wide
 * screen they are one picture and the view travels across it; on a phone each line has its own.
 */
const FRAMES: PictureKey[] = ['plan', 'openings', 'training', 'cohort'];
const PLAN = PICTURES.indexOf('plan');

/**
 * Counts a value line up to its number and stamps it, once. The line rests on its full text:
 * the count is written over it and ends on it. Nothing runs under reduced motion.
 */
function countIn(element: HTMLElement, text: string) {
    const found = /\d[\d,]*/.exec(text);
    const node = element.firstChild;
    if (
        !found ||
        !node ||
        typeof element.animate !== 'function' ||
        window.matchMedia(REDUCED_MOTION).matches
    ) {
        return;
    }
    const target = Number(found[0].replace(/,/g, ''));
    const before = text.slice(0, found.index);
    const after = text.slice(found.index + found[0].length);
    animateIn(
        element,
        { opacity: 0, transform: 'scale(1.14)' },
        { duration: DUR.base, easing: EASES.out },
    );

    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
        const t = clamp((now - start) / DUR.show);
        const count = Math.round(target * (1 - (1 - t) ** 4)).toLocaleString('en-US');
        // Figure spaces, as wide as a digit, hold the missing digits' room at the front, so
        // the line keeps its final width and nothing on it or beside it moves while it counts.
        const room = String.fromCharCode(0x2007).repeat(
            Math.max(0, found[0].length - count.length),
        );
        node.nodeValue = t < 1 ? `${room}${before}${count}${after}` : text;
        if (t < 1) {
            frame = requestAnimationFrame(step);
        }
    };
    frame = requestAnimationFrame(step);
    return () => {
        cancelAnimationFrame(frame);
        node.nodeValue = text;
    };
}

/** What a line is worth, in /class's words. It counts in the first time `play` is true. */
function Value({ text, play, className }: { text: string; play: boolean; className: string }) {
    const ref = useRef<HTMLSpanElement>(null);
    useEffect(() => {
        if (play && ref.current) {
            return countIn(ref.current, text);
        }
    }, [play, text]);
    return (
        <span ref={ref} className={className}>
            {text}
        </span>
    );
}

/** Class covers as one picture. With `named`, each cover carries its class and its sensei. */
function Covers({
    tiles,
    label,
    named = false,
    eager,
}: {
    tiles: { title: string; sensei?: string; coverUrl: string }[];
    label: string;
    named?: boolean;
    eager: boolean;
}) {
    return (
        <div className={named ? c.classes : c.wall} role='img' aria-label={label}>
            {tiles.map((tile, index) => (
                <span key={tile.title} className={c.tile} style={{ '--i': index } as CSSProperties}>
                    <Image
                        src={tile.coverUrl}
                        alt=''
                        width={320}
                        height={180}
                        loading={eager ? 'eager' : 'lazy'}
                        // The covers live on other hosts and are served as they are, with CORS.
                        unoptimized
                        crossOrigin='anonymous'
                        onError={(event) => {
                            event.currentTarget.style.visibility = 'hidden';
                        }}
                    />
                    {named && (
                        <span className={c.tileText}>
                            <b>{tile.title}</b>
                            <span>{tile.sensei}</span>
                        </span>
                    )}
                </span>
            ))}
        </div>
    );
}

/** One picture: the class covers, the library's covers, or a view of the training plan. */
function Shot({
    picture,
    frame,
    on,
    near,
    color,
    shotRef,
}: {
    picture: PictureKey;
    /** Which view of the training plan picture shows. Undefined for the covers. */
    frame: number | undefined;
    /** False while the picture waits to be uncovered. */
    on: boolean;
    /** True once the section is close: the pictures then load ahead of their turn. */
    near: boolean;
    color: string;
    shotRef: Ref<HTMLElement>;
}) {
    return (
        <figure
            ref={shotRef}
            className={c.shot}
            data-picture={picture}
            // A close-up has its own picture on a phone only.
            data-closeup={FRAMES.indexOf(picture) > 0 || undefined}
            data-frame={frame}
            data-on={on}
            style={accent(color)}
        >
            {/* The figure keeps its place; the frame inside it is what gets uncovered. */}
            <div className={c.frame}>
                {picture === 'classes' && (
                    <Covers
                        tiles={CLASS_TILES}
                        label={INCLUDED.pictures.classes}
                        named
                        eager={near}
                    />
                )}
                {picture === 'library' && (
                    <Covers tiles={LIBRARY_TILES} label={INCLUDED.pictures.library} eager={near} />
                )}
                {frame !== undefined && (
                    <Image
                        src={mockImage}
                        alt={INCLUDED.pictures[picture]}
                        sizes='(min-width: 1000px) 900px, 200vw'
                        loading={near ? 'eager' : 'lazy'}
                        className={c.mock}
                    />
                )}
            </div>
        </figure>
    );
}

/**
 * Everything else a Sensei Review member gets: the lines of the Workshops and Core offers,
 * imported from /class. The line the visitor is reading lights up in its plan's colour, its
 * value counts in, the rail fills, and the picture beside it changes: covers of the week's
 * classes, the library's covers, then a view that travels across the training plan.
 */
export function Included({ ground }: SectionProps) {
    const trackRef = useRef<HTMLDivElement>(null);
    const fillRef = useRef<HTMLElement>(null);
    const lineRefs = useRef<(HTMLElement | null)[]>([]);
    const shotRefs = useRef<(HTMLElement | null)[]>([]);
    /** The line at the middle of the screen. */
    const [active, setActive] = useState(0);
    /** The furthest line read so far; -1 before the first. */
    const [reached, setReached] = useState(-1);
    /** One bit per picture that has been on screen. */
    const [seen, setSeen] = useState(0);
    const wide = useMedia(WIDE);
    const animate = useReducedMotion() === false;
    // Lazy until the section is three screens away, then every picture loads, so none is still
    // loading when its line is reached. The covers are served as large originals.
    const [nearRef, near] = useInView<HTMLDivElement>({ threshold: 0, rootMargin: '300% 0px' });

    // The line crossing the middle of the screen is the one being read.
    useEffect(() => {
        const observer = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    const index = lineRefs.current.indexOf(entry.target as HTMLElement);
                    if (entry.isIntersecting && index >= 0) {
                        setActive(index);
                        setReached((before) => Math.max(before, index));
                    }
                }
            },
            { rootMargin: '-45% 0px -45% 0px' },
        );
        lineRefs.current.forEach((line) => line && observer.observe(line));
        return () => observer.disconnect();
    }, []);

    // A picture is uncovered the first time a quarter of it is on screen.
    useEffect(() => {
        const observer = new IntersectionObserver(
            (entries) => {
                let bits = 0;
                for (const entry of entries) {
                    const index = shotRefs.current.indexOf(entry.target as HTMLElement);
                    if (entry.isIntersecting && index >= 0) {
                        bits |= 1 << index;
                        observer.unobserve(entry.target);
                    }
                }
                if (bits) {
                    setSeen((before) => before | bits);
                }
            },
            { threshold: 0.25 },
        );
        shotRefs.current.forEach((shot) => shot && observer.observe(shot));
        return () => observer.disconnect();
    }, []);

    // The rail fills down to the middle of the screen. Written straight to the element.
    useScrollProgress(trackRef, (info, track) => {
        const rect = track.getBoundingClientRect();
        const filled = clamp((info.viewportHeight / 2 - rect.top) / rect.height);
        if (fillRef.current) {
            fillRef.current.style.transform = `scaleY(${filled.toFixed(4)})`;
        }
    });

    /** Whether a picture is uncovered. Before the page knows the screen, every one is. */
    const isOn = (index: number) => {
        const inView = !animate || Boolean(seen & (1 << index));
        if (wide === undefined) {
            return true;
        }
        // On the sticky stage a picture covers the one before it when its line is reached.
        return wide && index > 0 ? index <= active : inView;
    };

    const frameOf = (index: number) => {
        const own = FRAMES.indexOf(PICTURES[index]);
        if (own < 0) {
            return undefined;
        }
        return wide && index === PLAN ? clamp(active - PLAN, 0, FRAMES.length - 1) : own;
    };

    return (
        <Section id={INCLUDED.anchor} ground={ground}>
            <SectionHeading id={INCLUDED.anchor} title={INCLUDED.headline} intro={INCLUDED.lede} />
            <div ref={nearRef} className={c.wrap}>
                <div ref={trackRef} className={c.track} data-armed={animate || undefined}>
                    <span className={c.rail} aria-hidden>
                        <i ref={fillRef} />
                    </span>
                    {GROUPS.map((group) => (
                        <Fragment key={group.kind}>
                            <div className={c.group} style={accent(kindVar(group.kind))}>
                                <h3 className={c.groupTitle}>{group.title}</h3>
                                {group.value && (
                                    <Value
                                        text={group.value}
                                        play={reached >= group.first}
                                        className={c.groupValue}
                                    />
                                )}
                            </div>
                            {group.items.map((item, offset) => {
                                const index = group.first + offset;
                                const current = reached >= 0 && index === active;
                                return (
                                    <Fragment key={item.picture}>
                                        <div
                                            ref={(element) => {
                                                lineRefs.current[index] = element;
                                            }}
                                            className={c.item}
                                            data-active={current}
                                            data-lit={index <= reached}
                                            aria-current={current ? 'true' : undefined}
                                            style={accent(kindVar(group.kind))}
                                        >
                                            <h4 className={c.title}>{item.title}</h4>
                                            {item.description && (
                                                <p className={s.body}>{item.description}</p>
                                            )}
                                            {item.also && (
                                                <ul className={c.also}>
                                                    {item.also.map((line, i) => (
                                                        <li
                                                            key={line}
                                                            style={{ '--i': i } as CSSProperties}
                                                        >
                                                            <Tick className={c.tick} />
                                                            {line}
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                            {item.value && (
                                                <Value
                                                    text={item.value}
                                                    play={index <= reached}
                                                    className={`${s.chip} ${c.value}`}
                                                />
                                            )}
                                        </div>
                                        <Shot
                                            picture={item.picture}
                                            frame={frameOf(index)}
                                            on={isOn(index)}
                                            near={near}
                                            color={kindVar(group.kind)}
                                            shotRef={(element) => {
                                                shotRefs.current[index] = element;
                                            }}
                                        />
                                    </Fragment>
                                );
                            })}
                        </Fragment>
                    ))}
                </div>
                <p className={`${s.body} ${c.footnote}`}>{INCLUDED.footnote}</p>
            </div>
        </Section>
    );
}
