'use client';

import { Fragment } from 'react';
import { ANCHORS } from '../../content/shared';
import {
    approvedTestimonials,
    showTestimonials,
    Testimonial,
    TESTIMONIALS,
} from '../../content/testimonials';
import { DUR, EASES, useReveal } from '../../motion';
import s from '../../page.module.css';
import { Section, SectionHeading, SectionProps } from '../../ui';
import t from './testimonials.module.css';

/** The pause between one line of a quote and the next. */
const LINE_GAP = 90;

/**
 * Brings a quote up line by line from behind each line's own edge, then the member's name.
 * The lines are measured here, so they are the lines this screen breaks the quote into.
 */
function revealLines(figure: HTMLElement | null) {
    if (!figure) {
        return;
    }
    let line = -1;
    let top = Number.NaN;
    // Measure every word first, then animate, so the layout is read once.
    const words = Array.from(figure.querySelectorAll<HTMLElement>(`.${t.word}`)).map((word) => {
        if (word.offsetTop !== top) {
            top = word.offsetTop;
            line += 1;
        }
        return [word, line] as const;
    });
    const timing = { easing: EASES.out, fill: 'backwards' } as const;
    words.forEach(([word, at]) => {
        word.firstElementChild?.animate?.([{ translate: '0 110%' }, {}], {
            ...timing,
            duration: DUR.show,
            delay: at * LINE_GAP,
        });
    });
    figure.querySelector(`.${t.who}`)?.animate?.([{ opacity: 0, translate: '0 10px' }, {}], {
        ...timing,
        duration: DUR.base,
        delay: (line + 1) * LINE_GAP + 120,
    });
}

/**
 * One member's words, exactly as they wrote them, then who they are. The quote comes up line
 * by line the first time it scrolls into view. It rests finished: the reveal is armed only
 * for a quote that is still below the screen, and never under reduced motion.
 */
function Quote({ item }: { item: Testimonial }) {
    const figure = useReveal<HTMLElement>({
        threshold: 0.25,
        onReveal: () => revealLines(figure.current),
    });
    const words = item.quote.split(' ');

    return (
        <figure ref={figure} className={t.item}>
            <blockquote className={t.quote}>
                <p>
                    {words.map((word, index) => (
                        <Fragment key={index}>
                            {index > 0 && ' '}
                            <span className={t.word}>
                                <span>{word}</span>
                            </span>
                        </Fragment>
                    ))}
                </p>
            </blockquote>
            <figcaption className={t.who}>
                <span className={t.name}>{item.name}</span>
                <span className={s.body}>{item.context}</span>
            </figcaption>
        </figure>
    );
}

/**
 * What members say: every approved quote at once, one under the other, never a carousel.
 * With fewer approved testimonials than the minimum the section is not shown, and the page
 * lays out its grounds without it.
 */
export function Testimonials({ ground }: SectionProps) {
    if (!showTestimonials()) {
        return null;
    }
    return (
        <Section id={ANCHORS.testimonials} ground={ground}>
            <SectionHeading
                id={ANCHORS.testimonials}
                title={TESTIMONIALS.headline}
                intro={TESTIMONIALS.kicker}
            />
            <div className={t.list}>
                {approvedTestimonials().map((item) => (
                    <Quote key={item.name} item={item} />
                ))}
            </div>
        </Section>
    );
}
