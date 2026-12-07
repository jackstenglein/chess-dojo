'use client';

// Proof: short pull quotes from real members, on newsprint. Only quotes Kostya approved are
// shown, and with fewer than three approved the section is not rendered at all.

import { motion } from 'motion/react';
import { MIN_TESTIMONIALS, Testimonial, TESTIMONIALS, TESTIMONIALS_HEAD } from '../content';
import {
    BODY,
    CONDENSED,
    Diamond,
    DISPLAY,
    grain,
    INK,
    ORANGE,
    PUNCH,
    useStill,
} from './fightCard';

const css = `
.fc-tq { position:relative; background:${ORANGE}; color:${INK}; padding:56px 0 64px; }
.fc-tq:after { content:''; position:absolute; inset:0; background-image:${grain(0.28, 7)}; mix-blend-mode:multiply; pointer-events:none; }
.fc-tq-kicker { display:flex; align-items:center; gap:12px; margin:0 0 12px; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; text-transform:uppercase; }
.fc-tq-title { margin:0 0 30px; font-family:${DISPLAY}; font-weight:400; text-transform:uppercase; font-size:56px; line-height:.9; letter-spacing:-0.005em; }
.fc-tq-list { list-style:none; margin:0; padding:0; display:grid; grid-template-columns:1fr; border-top:3px solid ${INK}; }
.fc-tq-list:before { content:''; display:block; height:0; border-top:1px solid ${INK}; margin-top:3px; grid-column:1 / -1; }
.fc-tq-item { padding:26px 0 28px; border-bottom:1px solid rgba(23,17,12,.4); }
.fc-tq-item figure { margin:0; display:flex; flex-direction:column; gap:18px; height:100%; }
.fc-tq-mark { display:block; font-family:${DISPLAY}; font-size:96px; line-height:.6; height:42px; color:${INK}; }
.fc-tq-item blockquote { margin:0; font-family:${BODY}; font-size:20px; line-height:1.5; }
.fc-tq-item blockquote p { margin:0; }
.fc-tq-item figcaption { margin-top:auto; padding-top:12px; border-top:2px solid ${INK}; display:flex; flex-direction:column; gap:2px; }
.fc-tq-name { font-family:${CONDENSED}; font-weight:600; font-size:19px; letter-spacing:.06em; text-transform:uppercase; }
.fc-tq-ctx { font-family:${CONDENSED}; font-weight:500; font-size:15px; letter-spacing:.08em; text-transform:uppercase; color:#2A1C10; }

@media (min-width: 900px) {
  .fc-tq { padding:88px 0 96px; }
  .fc-tq-title { font-size:104px; margin-bottom:40px; }
  .fc-tq-list { grid-template-columns:repeat(3, minmax(0,1fr)); border-bottom:1px solid ${INK}; }
  .fc-tq-item { padding:34px 32px 30px; border-bottom:0; }
  .fc-tq-item:first-of-type { padding-left:0; }
  .fc-tq-item:last-of-type { padding-right:0; }
  .fc-tq-item + .fc-tq-item { border-left:1px solid ${INK}; }
  .fc-tq-item blockquote { font-size:22px; }
}
`;

/** The quotes Kostya approved, or none when there are too few to make a section. */
export function approvedTestimonials(quotes: Testimonial[]): Testimonial[] {
    const approved = quotes.filter((q) => q.approved);
    return approved.length >= MIN_TESTIMONIALS ? approved : [];
}

export function Testimonials({ quotes = TESTIMONIALS }: { quotes?: Testimonial[] }) {
    const reduce = useStill();
    const shown = approvedTestimonials(quotes);
    if (shown.length === 0) {
        return null;
    }

    return (
        <section className='fc-tq' aria-labelledby='fc-tq-title'>
            <style>{css}</style>
            <div className='fc-wrap'>
                <p className='fc-tq-kicker'>
                    <Diamond />
                    {TESTIMONIALS_HEAD.kicker}
                </p>
                <h2 id='fc-tq-title' className='fc-tq-title'>
                    {TESTIMONIALS_HEAD.title}
                </h2>
                <ul className='fc-tq-list'>
                    {shown.map((t, i) => (
                        <motion.li
                            key={t.name + t.context}
                            className='fc-tq-item'
                            initial={reduce ? false : { opacity: 0, y: 28, skewY: -4 }}
                            whileInView={{ opacity: 1, y: 0, skewY: 0 }}
                            viewport={{ once: true, amount: 0.3 }}
                            transition={
                                reduce
                                    ? { duration: 0 }
                                    : { duration: 0.55, ease: PUNCH, delay: i * 0.1 }
                            }
                        >
                            <figure>
                                <span className='fc-tq-mark' aria-hidden>
                                    “
                                </span>
                                <blockquote>
                                    <p>{t.quote}</p>
                                </blockquote>
                                <figcaption>
                                    <span className='fc-tq-name'>{t.name}</span>
                                    <span className='fc-tq-ctx'>{t.context}</span>
                                </figcaption>
                            </figure>
                        </motion.li>
                    ))}
                </ul>
            </div>
        </section>
    );
}
