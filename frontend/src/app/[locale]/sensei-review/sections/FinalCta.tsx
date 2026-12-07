'use client';

// The last "Join Sensei Review", on black stock. It buys through the same checkout bridge as
// the hero (JoinButton), so the visitor's interval and login state carry over.

import { motion } from 'motion/react';
import { FINAL_CTA, FINAL_CTA_ELEMENT_ID, HERO, SAMPLE_ELEMENT_ID } from '../content';
import {
    CONDENSED,
    CREAM_DIM,
    DISPLAY,
    JoinButton,
    NEWSPRINT,
    ORANGE,
    PlayTriangle,
    PUNCH,
    useStill,
} from './fightCard';

const css = `
.fc-final { padding:64px 0 72px; }
.fc-final-rule { border-top:3px solid ${NEWSPRINT}; border-bottom:1px solid ${NEWSPRINT}; height:3px; margin-bottom:26px; }
.fc-final-bill { display:flex; flex-wrap:wrap; align-items:center; gap:6px 14px; margin:0 0 18px; padding:0; list-style:none; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; text-transform:uppercase; color:${ORANGE}; }
.fc-final-bill li { display:inline-flex; align-items:center; gap:14px; }
.fc-final-bill li + li:before { content:''; width:8px; height:8px; background:currentColor; transform:rotate(45deg); }
.fc-final-title { margin:0; max-width:11em; font-family:${DISPLAY}; font-weight:400; text-transform:uppercase; font-size:60px; line-height:.88; color:${NEWSPRINT}; }
.fc-final-sub { margin:22px 0 30px; max-width:30em; font-size:18px; line-height:1.55; color:${CREAM_DIM}; }
.fc-final-act { display:flex; flex-wrap:wrap; align-items:center; gap:18px 28px; }
.fc-final .fc-member p { color:${NEWSPRINT}; }

@media (min-width: 900px) {
  .fc-final { padding:110px 0 120px; }
  .fc-final-title { font-size:128px; }
  .fc-final-sub { font-size:21px; margin:30px 0 40px; }
  .fc-final-bill { font-size:17px; }
}
`;

export function FinalCta() {
    const reduce = useStill();

    return (
        <section
            className='fc-black fc-final'
            id={FINAL_CTA_ELEMENT_ID}
            aria-labelledby='fc-final-title'
        >
            <style>{css}</style>
            <div className='fc-wrap'>
                <div className='fc-final-rule' aria-hidden />
                <ul className='fc-final-bill' aria-label={FINAL_CTA.kicker}>
                    <li>{FINAL_CTA.kicker}</li>
                    <li>{HERO.billing[0]}</li>
                    <li>{HERO.billing[3]}</li>
                </ul>
                <motion.h2
                    id='fc-final-title'
                    className='fc-final-title'
                    initial={reduce ? false : { opacity: 0, scale: 1.12, x: -40 }}
                    whileInView={{ opacity: 1, scale: 1, x: 0 }}
                    viewport={{ once: true, amount: 0.5 }}
                    transition={reduce ? { duration: 0 } : { duration: 0.55, ease: PUNCH }}
                    style={{ transformOrigin: 'left center' }}
                >
                    {FINAL_CTA.title}
                </motion.h2>
                <p className='fc-final-sub'>{FINAL_CTA.sub}</p>
                <div className='fc-final-act'>
                    <JoinButton from='final' />
                    <a className='fc-link' href={`#${SAMPLE_ELEMENT_ID}`}>
                        <PlayTriangle />
                        {HERO.watchLink}
                    </a>
                </div>
            </div>
        </section>
    );
}
