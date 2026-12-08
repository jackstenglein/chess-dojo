'use client';

import { CSSProperties, useState } from 'react';
import { FAQ, FaqItem } from '../../content/faq';
import { ANCHORS } from '../../content/shared';
import { chunkDelay, useReveal } from '../../motion';
import s from '../../page.module.css';
import { Section, SectionHeading, SectionProps } from '../../ui';
import f from './faq.module.css';

/** COPY.md's eight, in its order. The ninth joins only once the content file marks it ready. */
const ITEMS: FaqItem[] = FAQ.showLegacyNameItem ? [...FAQ.items, FAQ.legacyNameItem] : FAQ.items;

/**
 * Questions before you join: a list of disclosures. Each question is a real button inside its
 * own heading, so Tab moves between questions and Enter or Space opens and closes one. Any
 * number can be open at once, and the first one (cancelling) starts open.
 *
 * The list is ruled in the first time it scrolls into view: each hairline is drawn and its
 * question follows. A question opened with the pointer opens smoothly; opened from the
 * keyboard it opens at once.
 */
export function Faq({ ground }: SectionProps) {
    const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set([0]));
    /** The last toggle came from the keyboard (a click with no pointer behind it). */
    const [instant, setInstant] = useState(false);
    const list = useReveal<HTMLDivElement>({ threshold: 0.15 });

    const toggle = (index: number, fromKeyboard: boolean) => {
        setInstant(fromKeyboard);
        setOpen((current) => {
            const next = new Set(current);
            if (!next.delete(index)) {
                next.add(index);
            }
            return next;
        });
    };

    return (
        <Section id={ANCHORS.faq} ground={ground}>
            <div className={f.layout}>
                <div className={f.head}>
                    <SectionHeading id={ANCHORS.faq} title={FAQ.headline} />
                </div>
                <div ref={list} className={f.list} data-instant={instant || undefined}>
                    {ITEMS.map((item, index) => {
                        const isOpen = open.has(index);
                        const answerId = `${ANCHORS.faq}-answer-${index}`;
                        return (
                            <div
                                key={item.question}
                                className={f.item}
                                data-open={isOpen}
                                style={{ '--at': `${chunkDelay(index)}ms` } as CSSProperties}
                            >
                                <h3 className={s.h3} data-chunk>
                                    <button
                                        type='button'
                                        className={f.question}
                                        aria-expanded={isOpen}
                                        aria-controls={answerId}
                                        onClick={(event) => toggle(index, event.detail === 0)}
                                    >
                                        <span>{item.question}</span>
                                        <i aria-hidden className={f.mark} />
                                    </button>
                                </h3>
                                <div id={answerId} className={f.answer} aria-hidden={!isOpen}>
                                    <div data-chunk={isOpen ? 'fade' : undefined}>
                                        <p className={s.body}>{item.answer}</p>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </Section>
    );
}
