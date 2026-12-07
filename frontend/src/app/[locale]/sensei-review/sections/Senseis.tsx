'use client';

// "In the corner": the six senseis in their real colour photos on orange poster stock, each with
// their title and the workshops they teach. Nothing here pairs a sensei with a team.

import { motion } from 'motion/react';
import Image from 'next/image';
import friedel from '../../class/assets/friedel.webp';
import perelshteyn from '../../class/assets/perelshteyn.webp';
import tatev from '../../class/assets/tatev.webp';
import david from '../assets/senseis/david-photo.webp';
import jesse from '../assets/senseis/jesse-photo.webp';
import kostya from '../assets/senseis/kostya-photo.webp';
import { SenseiId, SENSEIS_SECTION } from '../content';
import { CONDENSED, DISPLAY, INK, ORANGE, PUNCH, useStill } from './fightCard';

const PORTRAITS: Record<SenseiId, typeof jesse> = {
    jesse,
    friedel,
    perelshteyn,
    kostya,
    tatev,
    david,
};

const css = `
.fc-corner { padding:48px 0 56px; }
.fc-corner-head { border-top:3px solid ${INK}; padding-top:3px; }
.fc-corner-head:before { content:''; display:block; border-top:1px solid ${INK}; margin-bottom:18px; }
.fc-corner h2 { margin:0; font-family:${DISPLAY}; font-weight:400; text-transform:uppercase; line-height:.88; letter-spacing:-0.01em; font-size:min(19vw, 104px); }
.fc-corner-bill { display:flex; flex-wrap:wrap; align-items:center; gap:6px 14px; margin:14px 0 0; padding:0; list-style:none; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; text-transform:uppercase; }
.fc-corner-bill li { display:inline-flex; align-items:center; gap:14px; }
.fc-corner-bill li + li:before { content:''; width:8px; height:8px; background:currentColor; transform:rotate(45deg); }
.fc-corner-intro { margin:14px 0 0; font-size:18px; line-height:1.55; color:#2A1C10; max-width:30em; }

.fc-corner-list { list-style:none; margin:30px 0 0; padding:0; display:grid; grid-template-columns:1fr; border-top:3px solid ${INK}; }
.fc-corner-list > li { border-bottom:1px solid rgba(23,17,12,.6); }
.fc-sensei { display:grid; grid-template-columns:128px minmax(0,1fr); gap:16px; align-items:start; padding:16px 0; }
.fc-sensei-print { margin:0; position:relative; aspect-ratio:4/5; overflow:hidden; background:#15110E; border:3px solid ${INK}; }
.fc-sensei-print img { width:100%; height:100%; object-fit:cover; object-position:50% 20%; display:block; }
.fc-sensei h3 { margin:0; display:flex; flex-direction:column; align-items:flex-start; gap:6px; font-weight:400; }
.fc-sensei-title { display:inline-block; background:${INK}; color:${ORANGE}; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; padding:3px 8px 2px; }
.fc-sensei-name { font-family:${DISPLAY}; text-transform:uppercase; font-size:32px; line-height:.92; letter-spacing:-0.005em; }
.fc-sensei-label { margin:12px 0 0; font-family:${CONDENSED}; font-weight:600; font-size:13px; letter-spacing:.14em; text-transform:uppercase; border-top:2px solid ${INK}; padding-top:5px; }
.fc-sensei ul { list-style:none; margin:0; padding:0; }
.fc-sensei ul li { padding:5px 0; border-bottom:1px solid rgba(23,17,12,.28); font-family:${CONDENSED}; font-weight:600; font-size:17px; line-height:1.15; letter-spacing:.02em; text-transform:uppercase; }
.fc-sensei ul li:last-child { border-bottom:0; }

@media (min-width: 900px) {
  .fc-corner { padding:72px 0 88px; }
  .fc-corner-top { display:grid; grid-template-columns:minmax(0,1.4fr) minmax(0,1fr); gap:40px; align-items:end; }
  .fc-corner-bill { font-size:17px; gap:8px 22px; margin-top:0; }
  .fc-corner-bill li { gap:22px; }
  .fc-corner-list { grid-template-columns:repeat(3, minmax(0,1fr)); margin-top:40px; border-top:0; column-gap:40px; }
  .fc-corner-list > li { border-top:3px solid ${INK}; border-bottom:0; padding-bottom:28px; }
  .fc-sensei { grid-template-columns:1fr; gap:0; padding:0; }
  .fc-sensei-print { margin:0 0 14px; }
  .fc-sensei-name { font-size:44px; }
  .fc-sensei ul li { font-size:19px; }
}
`;

export function Senseis() {
    const reduce = useStill();
    const { heading, billing, intro, senseis } = SENSEIS_SECTION;

    return (
        <section className='fc-sheet fc-corner' id='senseis' aria-labelledby='senseis-heading'>
            <style>{css}</style>
            <div className='fc-wrap'>
                <div className='fc-corner-head'>
                    <div className='fc-corner-top'>
                        <motion.h2
                            id='senseis-heading'
                            initial={reduce ? false : { opacity: 0, x: -36, skewX: -8 }}
                            whileInView={{ opacity: 1, x: 0, skewX: 0 }}
                            viewport={{ once: true, amount: 0.6 }}
                            transition={{ duration: 0.55, ease: PUNCH }}
                        >
                            {heading}
                        </motion.h2>
                        <div>
                            <ul className='fc-corner-bill'>
                                {billing.map((item) => (
                                    <li key={item}>{item}</li>
                                ))}
                            </ul>
                            <p className='fc-corner-intro'>{intro}</p>
                        </div>
                    </div>
                </div>

                <ul className='fc-corner-list'>
                    {senseis.map((sensei, index) => (
                        <motion.li
                            key={sensei.id}
                            initial={reduce ? false : { opacity: 0, y: 28, scale: 1.04 }}
                            whileInView={{ opacity: 1, y: 0, scale: 1 }}
                            viewport={{ once: true, amount: 0.3 }}
                            transition={{ duration: 0.55, ease: PUNCH, delay: (index % 3) * 0.08 }}
                        >
                            <article className='fc-sensei' aria-labelledby={`sensei-${sensei.id}`}>
                                <figure className='fc-sensei-print'>
                                    <Image
                                        src={PORTRAITS[sensei.id]}
                                        alt={sensei.alt}
                                        sizes='(min-width: 900px) 30vw, 128px'
                                    />
                                </figure>
                                <div>
                                    <h3 id={`sensei-${sensei.id}`}>
                                        <span className='fc-sensei-title'>{sensei.title}</span>{' '}
                                        <span className='fc-sensei-name'>{sensei.name}</span>
                                    </h3>
                                    <p className='fc-sensei-label'>Teaches</p>
                                    <ul>
                                        {sensei.workshops.map((workshop) => (
                                            <li key={workshop}>{workshop}</li>
                                        ))}
                                    </ul>
                                </div>
                            </article>
                        </motion.li>
                    ))}
                </ul>
            </div>
        </section>
    );
}
