'use client';

import Image from 'next/image';
import { CSSProperties, useRef, useState } from 'react';
import { SenseiId, SENSEIS } from '../../content/senseis';
import { ANCHORS } from '../../content/shared';
import { chunkDelay, useReveal } from '../../motion';
import s from '../../page.module.css';
import { accent, kindVar } from '../../palette';
import { Section, SectionHeading, SectionProps } from '../../ui';
import david from './assets/david.webp';
import friedel from './assets/friedel.webp';
import jesse from './assets/jesse.webp';
import kostya from './assets/kostya.webp';
import perelshteyn from './assets/perelshteyn.webp';
import tatev from './assets/tatev.webp';
import c from './senseis.module.css';

/** Real colour photos on one ground. assets/PROVENANCE.md lists where each comes from. */
const PHOTOS: Record<SenseiId, string> = {
    jesse,
    friedel,
    perelshteyn,
    kostya,
    tatev,
    david,
};

type Sensei = (typeof SENSEIS.senseis)[number];

/**
 * A photo's turn to be uncovered, counted along its own row. The band is six, three or two
 * across, and the stylesheet picks the turn that fits.
 */
const place = (index: number) =>
    ({
        '--at6': `${chunkDelay(index)}ms`,
        '--at3': `${chunkDelay(index % 3)}ms`,
        '--at2': `${chunkDelay(index % 2)}ms`,
    }) as CSSProperties;

/**
 * The page's one full-width photo section: the six senseis side by side, each with their title
 * and one line. Each photo is uncovered as it scrolls into view. Hovering a photo, moving
 * keyboard focus to it or tapping it shows the workshops that sensei teaches, marked with the
 * workshops' colour. Nothing here pairs a sensei with a review team.
 */
export function Senseis({ ground }: SectionProps) {
    /** Opened with a tap, a click or Enter: stays open until it is closed or another opens. */
    const [pinned, setPinned] = useState<SenseiId | null>(null);
    /** Open only while the mouse or keyboard focus is on the photo. */
    const [peeked, setPeeked] = useState<SenseiId | null>(null);

    const leave = (id: SenseiId) => setPeeked((current) => (current === id ? null : current));

    return (
        <Section id={ANCHORS.senseis} ground={ground} bare className={c.section}>
            <div className={c.head}>
                <SectionHeading
                    id={ANCHORS.senseis}
                    title={SENSEIS.headline}
                    intro={SENSEIS.intro}
                    align='center'
                />
            </div>
            <ul className={c.band}>
                {SENSEIS.senseis.map((sensei, index) => (
                    <SenseiCard
                        key={sensei.id}
                        sensei={sensei}
                        index={index}
                        open={pinned === sensei.id || peeked === sensei.id}
                        onToggle={() =>
                            setPinned((current) => (current === sensei.id ? null : sensei.id))
                        }
                        onEnter={() => setPeeked(sensei.id)}
                        onLeave={() => leave(sensei.id)}
                        onClose={() => {
                            setPinned(null);
                            setPeeked(null);
                        }}
                    />
                ))}
            </ul>
        </Section>
    );
}

function SenseiCard({
    sensei,
    index,
    open,
    onToggle,
    onEnter,
    onLeave,
    onClose,
}: {
    sensei: Sensei;
    index: number;
    open: boolean;
    onToggle: () => void;
    onEnter: () => void;
    onLeave: () => void;
    onClose: () => void;
}) {
    /** Each card plays alone, so a row of two on a phone is uncovered when that row arrives. */
    const card = useReveal<HTMLLIElement>({ threshold: 0.35 });
    const panelId = `sensei-${sensei.id}-teaches`;
    /** A press also moves focus to the button. Only focus from the keyboard opens the list. */
    const pressed = useRef(false);
    const label = SENSEIS.topicsButton(sensei.fullName);

    return (
        <li ref={card} className={c.card} data-open={open} style={place(index)}>
            <div className={c.tile}>
                <Image
                    className={c.photo}
                    src={PHOTOS[sensei.id]}
                    alt={sensei.fullName}
                    fill
                    sizes='(min-width: 1200px) 17vw, (min-width: 700px) 34vw, 50vw'
                />
                <button
                    type='button'
                    className={c.toggle}
                    aria-label={label}
                    aria-expanded={open}
                    aria-controls={panelId}
                    onClick={onToggle}
                    onPointerEnter={(event) => {
                        // A finger has no hover: a tap opens and closes through the click.
                        if (event.pointerType === 'mouse') {
                            onEnter();
                        }
                    }}
                    onPointerLeave={onLeave}
                    onPointerDown={() => {
                        pressed.current = true;
                    }}
                    onFocus={() => {
                        if (!pressed.current) {
                            onEnter();
                        }
                    }}
                    onBlur={() => {
                        pressed.current = false;
                        onLeave();
                    }}
                    onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                            onClose();
                        }
                    }}
                >
                    <i aria-hidden>
                        <svg viewBox='0 0 24 24' fill='none' stroke='currentColor'>
                            <path d='M12 5v14M5 12h14' strokeWidth={1.7} strokeLinecap='round' />
                        </svg>
                    </i>
                </button>
            </div>
            <h3 className={c.name}>
                <span>{sensei.title}</span> {sensei.name}
            </h3>
            <p className={c.line}>{sensei.line}</p>
            <div id={panelId} className={c.panel} aria-hidden={!open}>
                <div className={c.panelBody}>
                    <p className={c.panelLabel} style={accent(kindVar('workshop'))}>
                        <i className={s.dot} aria-hidden />
                        {SENSEIS.topicsLabel}
                    </p>
                    <ul aria-label={label}>
                        {sensei.workshops.map((workshop) => (
                            <li key={workshop}>{workshop}</li>
                        ))}
                    </ul>
                </div>
            </div>
        </li>
    );
}
