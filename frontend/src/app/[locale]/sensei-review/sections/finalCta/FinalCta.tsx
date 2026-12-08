'use client';

import Image from 'next/image';
import { CSSProperties } from 'react';
import { FINAL_CTA } from '../../content/finalCta';
import { SenseiId, SENSEIS } from '../../content/senseis';
import { ANCHORS } from '../../content/shared';
import { useJoin } from '../../join';
import { useReveal } from '../../motion';
import s from '../../page.module.css';
import { accent, kindVar } from '../../palette';
import { JoinButton, Section, SectionHeading, SectionProps } from '../../ui';
import david from '../senseis/assets/david.webp';
import friedel from '../senseis/assets/friedel.webp';
import jesse from '../senseis/assets/jesse.webp';
import kostya from '../senseis/assets/kostya.webp';
import perelshteyn from '../senseis/assets/perelshteyn.webp';
import tatev from '../senseis/assets/tatev.webp';
import c from './finalCta.module.css';

/** The Senseis section's photos (ticket 06), here as small portraits. */
const PHOTOS: Record<SenseiId, string> = {
    jesse,
    friedel,
    perelshteyn,
    kostya,
    tatev,
    david,
};

/** Read out in place of six unnamed pictures. */
const SENSEI_NAMES = SENSEIS.senseis.map((sensei) => sensei.fullName).join(', ');

/**
 * The last ask on the page, on one raised panel in the sensei colour: the six senseis, the
 * headline, one sentence, the join button and the price line. A member already on Sensei
 * Review gets the note and the link from the button, and no price.
 */
export function FinalCta({ ground }: SectionProps) {
    const { mode } = useJoin();
    const panel = useReveal<HTMLDivElement>({ threshold: 0.3 });

    return (
        <Section id={ANCHORS.finalCta} ground={ground}>
            <div ref={panel} className={c.panel} style={accent(kindVar('sensei'))}>
                <div className={c.faces} role='img' aria-label={SENSEI_NAMES}>
                    {SENSEIS.senseis.map((sensei, index) => (
                        <span
                            key={sensei.id}
                            className={c.face}
                            style={{ '--i': index } as CSSProperties}
                            data-chunk
                        >
                            <Image src={PHOTOS[sensei.id]} alt='' fill sizes='72px' />
                        </span>
                    ))}
                </div>
                <div data-chunk>
                    <SectionHeading
                        id={ANCHORS.finalCta}
                        title={FINAL_CTA.headline}
                        intro={FINAL_CTA.sentence}
                        align='center'
                    />
                </div>
                <div className={c.ask} data-chunk>
                    <JoinButton location='final-cta' label={FINAL_CTA.button} />
                    {mode !== 'current' && <p className={s.body}>{FINAL_CTA.priceLine}</p>}
                </div>
            </div>
        </Section>
    );
}
