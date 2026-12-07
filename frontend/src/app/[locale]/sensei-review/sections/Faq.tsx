'use client';

// The FAQ: a ruled list on orange poster stock. Each question opens in place (<details>), so
// the answers stay in the page for search and screen readers.

import { motion } from 'motion/react';
import { FAQ, FAQ_HEAD } from '../content';
import { BODY, CONDENSED, Diamond, DISPLAY, INK, PUNCH, useStill } from './fightCard';

const css = `
.fc-faq { padding:56px 0 64px; }
.fc-faq-grid { display:grid; grid-template-columns:1fr; gap:26px; }
.fc-faq-kicker { display:flex; align-items:center; gap:12px; margin:0 0 12px; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; text-transform:uppercase; }
.fc-faq-title { margin:0; font-family:${DISPLAY}; font-weight:400; text-transform:uppercase; font-size:56px; line-height:.9; }
.fc-faq-list { list-style:none; margin:0; padding:0; border-top:3px solid ${INK}; }
.fc-faq-list > li { border-bottom:1px solid ${INK}; }
.fc-faq-list > li:first-child { border-top:1px solid ${INK}; margin-top:3px; }
.fc-faq details > summary { list-style:none; display:grid; grid-template-columns:38px 1fr 26px; align-items:baseline; gap:10px; padding:18px 0; cursor:pointer; }
.fc-faq details > summary::-webkit-details-marker { display:none; }
.fc-faq-num { font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; }
.fc-faq-q { font-family:${CONDENSED}; font-weight:600; font-size:23px; line-height:1.1; letter-spacing:.02em; text-transform:uppercase; }
.fc-faq-plus { position:relative; width:18px; height:18px; align-self:center; justify-self:end; }
.fc-faq-plus:before, .fc-faq-plus:after { content:''; position:absolute; left:0; top:8px; width:18px; height:3px; background:${INK}; transition:transform .25s cubic-bezier(.16,1,.3,1); }
.fc-faq-plus:after { transform:rotate(90deg); }
.fc-faq details[open] .fc-faq-plus:after { transform:rotate(0deg); }
.fc-faq-a { margin:0; padding:0 0 22px 48px; font-family:${BODY}; font-size:18px; line-height:1.55; color:#2A1C10; max-width:40em; }

@media (min-width: 900px) {
  .fc-faq { padding:88px 0 96px; }
  .fc-faq-grid { grid-template-columns:minmax(0,1fr) minmax(0,1.6fr); gap:60px; align-items:start; }
  .fc-faq-head { position:sticky; top:100px; }
  .fc-faq-title { font-size:104px; }
  .fc-faq details > summary { grid-template-columns:56px 1fr 30px; padding:22px 0; }
  .fc-faq-q { font-size:28px; }
  .fc-faq-a { padding-left:66px; font-size:19px; }
}
`;

export function Faq() {
    const reduce = useStill();

    return (
        <section className='fc-sheet fc-faq' aria-labelledby='fc-faq-title'>
            <style>{css}</style>
            <div className='fc-wrap fc-faq-grid'>
                <div className='fc-faq-head'>
                    <p className='fc-faq-kicker'>
                        <Diamond />
                        {FAQ_HEAD.kicker}
                    </p>
                    <h2 id='fc-faq-title' className='fc-faq-title'>
                        {FAQ_HEAD.title}
                    </h2>
                </div>
                <ol className='fc-faq-list'>
                    {FAQ.map((item, i) => (
                        <motion.li
                            key={item.question}
                            initial={reduce ? false : { opacity: 0, x: -24, skewX: -8 }}
                            whileInView={{ opacity: 1, x: 0, skewX: 0 }}
                            viewport={{ once: true, amount: 0.6 }}
                            transition={
                                reduce
                                    ? { duration: 0 }
                                    : { duration: 0.45, ease: PUNCH, delay: i * 0.04 }
                            }
                        >
                            <details open={i === 0}>
                                <summary>
                                    <span className='fc-faq-num' aria-hidden>
                                        {String(i + 1).padStart(2, '0')}
                                    </span>
                                    <span className='fc-faq-q'>{item.question}</span>
                                    <span className='fc-faq-plus' aria-hidden />
                                </summary>
                                <p className='fc-faq-a'>{item.answer}</p>
                            </details>
                        </motion.li>
                    ))}
                </ol>
            </div>
        </section>
    );
}
