'use client';

// "How it works": a fight week of seven rounds on black stock, round four as the main event.
// Ported from prototype variant B (prototype/sensei-review-v3, 97957987).

import { motion } from 'motion/react';
import { HOW_IT_WORKS } from '../content';
import {
    CONDENSED,
    CREAM_DIM,
    DISPLAY,
    grain,
    INK,
    JoinButton,
    NEWSPRINT,
    ORANGE,
    PUNCH,
    useStill,
} from './fightCard';

const css = `
.fc-week { padding:64px 0 110px; }
.fc-week-head { display:grid; grid-template-columns:1fr; gap:14px; padding-bottom:26px; border-bottom:3px solid ${NEWSPRINT}; }
.fc-week-h2 { margin:0; font-family:${DISPLAY}; font-weight:400; text-transform:uppercase; font-size:56px; line-height:.92; letter-spacing:-0.005em; }
.fc-week-h2 span { color:${ORANGE}; }
.fc-week-sub { margin:0; font-size:18px; line-height:1.55; color:${CREAM_DIM}; max-width:30em; }
.fc-rounds { list-style:none; margin:0; padding:0; }
.fc-round { position:relative; display:grid; grid-template-columns:1fr; gap:6px; padding:22px 0 24px; border-bottom:1px solid rgba(242,233,216,.28); transform-origin:left center; }
.fc-rn { position:relative; z-index:1; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.2em; text-transform:uppercase; color:${ORANGE}; font-variant-numeric:tabular-nums; }
.fc-round h3 { position:relative; z-index:1; margin:0; font-family:${DISPLAY}; font-weight:400; text-transform:uppercase; font-size:34px; line-height:.98; letter-spacing:.002em; }
.fc-round-copy { position:relative; z-index:1; }
.fc-round p { margin:4px 0 0; font-size:18px; line-height:1.55; color:${CREAM_DIM}; max-width:34em; }
.fc-round .fc-round-note { margin-top:14px; padding-top:10px; border-top:1px solid rgba(23,17,12,.6); font-family:${CONDENSED}; font-weight:600; font-size:17px; line-height:1.35; letter-spacing:.04em; text-transform:uppercase; }
.fc-round.main { margin:0 -18px; padding:30px 18px 32px; background:${ORANGE}; color:${INK}; border-bottom:none; }
.fc-round.main:after { content:''; position:absolute; inset:0; background-image:${grain(0.28, 21)}; mix-blend-mode:multiply; pointer-events:none; }
.fc-round.main .fc-rn { color:${INK}; }
.fc-round.main h3 { font-size:54px; }
.fc-round.main p { color:#24170C; }
.fc-seal { position:relative; z-index:1; display:inline-flex; align-self:start; justify-self:start; margin-top:12px; padding:6px 12px; border:3px solid ${INK}; font-family:${CONDENSED}; font-weight:600; font-size:15px; line-height:1; letter-spacing:.14em; text-transform:uppercase; }
.fc-week-close { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:18px; margin-top:44px; padding-top:22px; border-top:3px solid ${NEWSPRINT}; }
.fc-week-close p { margin:0; font-family:${CONDENSED}; font-weight:600; font-size:24px; text-transform:uppercase; letter-spacing:.02em; }

@media (min-width: 900px) {
  .fc-week { padding:110px 0 150px; }
  .fc-week-head { grid-template-columns:1.3fr 1fr; align-items:end; gap:60px; }
  .fc-week-h2 { font-size:104px; }
  .fc-round { grid-template-columns: 170px minmax(0,1.1fr) minmax(0,1fr); gap:32px; align-items:baseline; padding:28px 0 30px; }
  .fc-round h3 { font-size:46px; }
  .fc-round p { margin:0; }
  .fc-round.main { margin:0 -40px; padding:44px 40px; grid-template-columns: 170px minmax(0,1.1fr) minmax(0,0.75fr) 150px; align-items:center; }
  .fc-round.main h3 { font-size:92px; }
  .fc-seal { width:136px; height:136px; margin:0; padding:0; align-self:center; justify-self:end; align-items:center; justify-content:center; text-align:center; border-radius:50%; font-size:17px; line-height:1.05; letter-spacing:.12em; box-shadow: inset 0 0 0 6px ${ORANGE}, inset 0 0 0 7.5px ${INK}; }
}
`;

const HEADING_ID = 'how-it-works-heading';
/** Rows punch in from the left with a skew that settles to 0. */
const PUNCHED_OUT = { opacity: 0, x: -56, skewX: -8 };
const SETTLED = { opacity: 1, x: 0, skewX: 0 };
const SEAL_SET = { scale: 1, opacity: 1, rotate: -10 };

export function HowItWorks() {
    const reduce = useStill();
    const { heading, sub, rounds, mainKey, seal, close } = HOW_IT_WORKS;

    return (
        <section className='fc-black fc-week' aria-labelledby={HEADING_ID}>
            <style>{css}</style>
            <div className='fc-wrap'>
                <div className='fc-week-head'>
                    <h2 id={HEADING_ID} className='fc-week-h2'>
                        {heading.before}
                        <span>{heading.accent}</span>
                        {heading.after}
                    </h2>
                    <p className='fc-week-sub'>{sub}</p>
                </div>
                <ol className='fc-rounds'>
                    {rounds.map((round, i) => {
                        const main = round.key === mainKey;
                        return (
                            <motion.li
                                key={round.key}
                                className={main ? 'fc-round main' : 'fc-round'}
                                initial={reduce ? false : PUNCHED_OUT}
                                // Reduced motion can switch on after the first render (SSR), so
                                // settle the row at once instead of waiting for it to scroll in.
                                animate={reduce ? SETTLED : undefined}
                                whileInView={reduce ? undefined : SETTLED}
                                viewport={{ once: true, margin: '0px 0px -12% 0px' }}
                                transition={
                                    reduce ? { duration: 0 } : { duration: 0.55, ease: PUNCH }
                                }
                            >
                                <span className='fc-rn'>Round {i + 1}</span>
                                <h3>{round.title}</h3>
                                <div className='fc-round-copy'>
                                    <p>{round.body}</p>
                                    {round.note && <p className='fc-round-note'>{round.note}</p>}
                                </div>
                                {main && (
                                    <motion.span
                                        className='fc-seal'
                                        initial={
                                            reduce ? false : { scale: 2, opacity: 0, rotate: -30 }
                                        }
                                        animate={reduce ? SEAL_SET : undefined}
                                        whileInView={reduce ? undefined : SEAL_SET}
                                        viewport={{ once: true }}
                                        transition={
                                            reduce
                                                ? { duration: 0 }
                                                : {
                                                      type: 'spring',
                                                      stiffness: 370,
                                                      damping: 14,
                                                      delay: 0.3,
                                                  }
                                        }
                                    >
                                        {seal}
                                    </motion.span>
                                )}
                            </motion.li>
                        );
                    })}
                </ol>
                <div className='fc-week-close'>
                    <p>{close}</p>
                    <JoinButton from='how-it-works' />
                </div>
            </div>
        </section>
    );
}
