'use client';

// The Fight card hero, ported from prototype variant B (prototype/sensei-review-v3, 97957987).

import { motion } from 'motion/react';
import Image from 'next/image';
import jesse from '../assets/jesse-halftone.webp';
import { HERO, JOIN_ELEMENT_ID, SAMPLE_ELEMENT_ID } from '../content';
import {
    CONDENSED,
    DISPLAY,
    INK,
    JoinButton,
    NEWSPRINT,
    ORANGE,
    PlayTriangle,
    PUNCH,
    useStill,
} from './fightCard';

const css = `
.fc-hero { padding:22px 0 34px; }
.fc-grid { display:grid; grid-template-columns:1fr; }
.fc-grid > .fc-portrait, .fc-grid > .fc-score { display:none; }
.fc-h1 { margin:0; display:grid; grid-template-columns:auto auto; justify-content:center; align-items:center; column-gap:14px; row-gap:4px; font-weight:400; }
.fc-name.l { grid-column:1 / -1; text-align:center; }
.fc-name { display:flex; flex-direction:column; font-family:${DISPLAY}; text-transform:uppercase; line-height:.86; letter-spacing:-0.012em; font-size:min(17vw, 150px); color:${INK}; filter:url(#fc-rough); }
.fc-vs { position:relative; display:flex; align-items:center; justify-content:center; width:78px; height:78px; border-radius:50%; background:${INK}; color:${ORANGE}; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.12em; text-transform:uppercase; box-shadow:0 0 0 4px ${ORANGE}, 0 0 0 6px ${INK}; }
.fc-bill { grid-area:bill; display:flex; flex-wrap:wrap; justify-content:center; align-items:center; gap:6px 14px; margin:0; padding:10px 0; border-top:3px solid ${INK}; border-bottom:1px solid ${INK}; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; text-transform:uppercase; list-style:none; }
.fc-bill li { display:inline-flex; align-items:center; gap:14px; }
.fc-bill li + li:before { content:''; width:8px; height:8px; background:currentColor; transform:rotate(45deg); }
/* phone: headline, one sentence, the CTA, then the billing line as the proof */
.fc-body { display:grid; grid-template-columns:1fr; grid-template-areas:'tag' 'act' 'bill' 'sub' 'under'; gap:18px; margin-top:18px; }
.fc-tag { grid-area:tag; margin:0; font-family:${CONDENSED}; font-weight:600; font-size:30px; line-height:1.04; letter-spacing:-0.005em; text-transform:uppercase; text-wrap:balance; }
.fc-sub { grid-area:sub; margin:0; font-size:18px; line-height:1.55; color:#2A1C10; max-width:34em; }
.fc-act { grid-area:act; display:flex; flex-wrap:wrap; align-items:center; gap:14px 24px; }
.fc-under { grid-area:under; list-style:none; margin:0; padding:0; border-top:3px solid ${INK}; }
.fc-under li { display:flex; justify-content:space-between; gap:12px; padding:7px 0; border-bottom:1px solid rgba(23,17,12,.6); font-family:${CONDENSED}; font-weight:600; text-transform:uppercase; letter-spacing:.04em; }
.fc-under li span:last-child { font-weight:500; letter-spacing:.08em; }
.fc-under li:nth-child(1) { font-size:21px; }
.fc-under li:nth-child(2) { font-size:18px; }
.fc-under li:nth-child(3) { font-size:16px; }
.fc-under li:nth-child(4) { font-size:15px; }
.fc-pair { display:grid; grid-template-columns:1.1fr 1fr; gap:14px; align-items:end; margin-top:28px; }
.fc-portrait { position:relative; margin:0; }
.fc-portrait img { width:100%; height:auto; display:block; }
.fc-portrait figcaption { margin-top:6px; font-family:${CONDENSED}; font-weight:600; font-size:13px; letter-spacing:.14em; text-transform:uppercase; border-top:2px solid ${INK}; padding-top:5px; }
.fc-score svg { width:100%; height:auto; display:block; overflow:visible; }

@media (min-width: 900px) {
  .fc-hero { padding:30px 0 44px; }
  .fc-grid { grid-template-columns: minmax(0,1fr) minmax(0,3.3fr) minmax(0,1fr); align-items:end; }
  .fc-grid > .fc-portrait, .fc-grid > .fc-score { display:block; }
  .fc-grid > .fc-portrait { margin-left:-40px; }
  .fc-grid > .fc-portrait figcaption { margin-left:40px; }
  .fc-grid > .fc-score { align-self:center; padding-left:10px; }
  .fc-h1 { grid-template-columns: minmax(0,1fr) 128px minmax(0,1fr); column-gap:18px; padding-bottom:20px; }
  .fc-name.l { grid-column:auto; }
  .fc-name { font-size:min(8.6vw, 150px); }
  .fc-name.l { text-align:right; }
  .fc-name.r { text-align:left; }
  .fc-vs { width:128px; height:128px; margin:0; font-size:21px; }
  .fc-bill { font-size:17px; gap:8px 22px; }
  .fc-bill li { gap:22px; }
  .fc-body { grid-template-columns: 1.25fr 1fr 0.85fr; grid-template-areas:'bill bill bill' 'tag act under' 'sub act under'; gap:10px 40px; align-items:start; margin-top:0; }
  .fc-bill { margin-bottom:20px; }
  .fc-tag { font-size:40px; }
  .fc-pair { display:none; }
}
`;

function Scoresheet() {
    const reduce = useStill();
    const { moves, markedMove, label: example } = HERO.scoresheet;
    const row = 25;
    const top = 74;
    const markY = top + (markedMove - 1) * row + 6;
    const label = { font: `600 11px ${CONDENSED}`, letterSpacing: '.14em' };
    const move = { font: `600 16px ${CONDENSED}` };

    return (
        <motion.div
            className='fc-score'
            initial={reduce ? false : { opacity: 0, y: -40, rotate: 9 }}
            animate={{ opacity: 1, y: 0, rotate: 3 }}
            transition={{ type: 'spring', stiffness: 170, damping: 16, delay: 0.75 }}
        >
            <svg
                viewBox='0 0 260 400'
                role='img'
                aria-label={`${example} scoresheet with a sensei's mark on move ${markedMove}`}
            >
                <rect
                    x='0'
                    y='0'
                    width='260'
                    height='400'
                    fill={NEWSPRINT}
                    stroke={INK}
                    strokeWidth='2'
                />
                <text
                    x='14'
                    y='26'
                    fill={INK}
                    style={{ font: `400 20px ${DISPLAY}`, letterSpacing: '.02em' }}
                >
                    SCORESHEET
                </text>
                <text x='246' y='26' textAnchor='end' fill={INK} style={label}>
                    {example.toUpperCase()}
                </text>
                <path d={`M14 36 H246 M14 ${top - 12} H246`} stroke={INK} strokeWidth='1' />
                <text x='38' y='56' fill={INK} style={label}>
                    WHITE
                </text>
                <text x='146' y='56' fill={INK} style={label}>
                    BLACK (YOU)
                </text>
                <path
                    d={`M130 ${top - 12} V${top + row * moves.length - 7}`}
                    stroke={INK}
                    strokeWidth='1'
                />
                {moves.map(([white, black], i) => {
                    const y = top + i * row;
                    return (
                        <g key={i}>
                            <path
                                d={`M14 ${y + row - 7} H246`}
                                stroke={INK}
                                strokeOpacity='.35'
                                strokeWidth='1'
                            />
                            <text
                                x='14'
                                y={y + 11}
                                fill={INK}
                                style={{ font: `500 12px ${CONDENSED}` }}
                            >
                                {i + 1}
                            </text>
                            <text x='38' y={y + 12} fill={INK} style={move}>
                                {white}
                            </text>
                            <text x='146' y={y + 12} fill={INK} style={move}>
                                {black}
                            </text>
                        </g>
                    );
                })}
                <motion.ellipse
                    cx='160'
                    cy={markY}
                    rx='30'
                    ry='14'
                    fill='none'
                    stroke={INK}
                    strokeWidth='2.6'
                    transform={`rotate(-6 160 ${markY})`}
                    initial={{ pathLength: reduce ? 1 : 0 }}
                    animate={reduce ? { pathLength: 1 } : { pathLength: [0, 1, 1, 0] }}
                    transition={
                        reduce
                            ? {}
                            : {
                                  duration: 6,
                                  times: [0, 0.18, 0.85, 1],
                                  repeat: Infinity,
                                  delay: 1.6,
                                  ease: 'easeInOut',
                              }
                    }
                />
                <motion.text
                    x='198'
                    y={markY - 2}
                    fill={INK}
                    style={{ font: `400 22px ${DISPLAY}` }}
                    initial={{ opacity: reduce ? 1 : 0 }}
                    animate={reduce ? { opacity: 1 } : { opacity: [0, 0, 1, 1, 0] }}
                    transition={
                        reduce
                            ? {}
                            : {
                                  duration: 6,
                                  times: [0, 0.16, 0.22, 0.85, 1],
                                  repeat: Infinity,
                                  delay: 1.6,
                              }
                    }
                >
                    ?!
                </motion.text>
                <text x='14' y='388' fill={INK} style={label}>
                    {`SENSEI MARK ON MOVE ${markedMove}`}
                </text>
            </svg>
        </motion.div>
    );
}

function Portrait({ priority }: { priority?: boolean }) {
    const reduce = useStill();
    return (
        <motion.figure
            className='fc-portrait'
            initial={reduce ? false : { clipPath: 'inset(100% 0 0 0)' }}
            animate={{ clipPath: 'inset(0% 0 0 0)' }}
            transition={{ duration: 1.1, ease: PUNCH, delay: 0.45 }}
        >
            <Image
                src={jesse}
                alt={HERO.portrait.alt}
                sizes='(min-width: 900px) 22vw, 50vw'
                priority={priority}
            />
            <figcaption>{HERO.portrait.caption}</figcaption>
        </motion.figure>
    );
}

export function Hero() {
    const reduce = useStill();
    const { left, medallion, right } = HERO.headlineLines;
    // Always give an end state: the server renders the start state before the client knows
    // about reduced motion, and the end state is what brings the line in either way.
    const punch = (from: number, delay: number) => ({
        initial: reduce ? false : { x: from, scale: 1.12, opacity: 0 },
        animate: { x: 0, scale: 1, opacity: 1 },
        transition: reduce ? { duration: 0 } : { duration: 0.55, ease: PUNCH, delay },
    });

    return (
        <section className='fc-sheet fc-hero' aria-labelledby='fc-hero-title'>
            <style>{css}</style>
            <svg width='0' height='0' style={{ position: 'absolute' }} aria-hidden>
                <filter id='fc-rough'>
                    <feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='1' seed='3' />
                    <feDisplacementMap in='SourceGraphic' scale='1.6' />
                </filter>
            </svg>
            <div className='fc-wrap'>
                <div className='fc-grid'>
                    <Portrait priority />
                    <h1 id='fc-hero-title' className='fc-h1' aria-label={HERO.headline}>
                        <motion.span className='fc-name l' aria-hidden {...punch(-90, 0.05)}>
                            {left.map((line) => (
                                <span key={line}>{line}</span>
                            ))}
                        </motion.span>
                        <motion.span
                            className='fc-vs'
                            aria-hidden
                            initial={reduce ? false : { scale: 2.2, rotate: -25, opacity: 0 }}
                            animate={{ scale: 1, rotate: 0, opacity: 1 }}
                            transition={{
                                type: 'spring',
                                stiffness: 380,
                                damping: 14,
                                delay: 0.38,
                            }}
                        >
                            {medallion}
                        </motion.span>
                        <motion.span className='fc-name r' aria-hidden {...punch(90, 0.15)}>
                            {right.map((line) => (
                                <span key={line}>{line}</span>
                            ))}
                        </motion.span>
                    </h1>
                    <Scoresheet />
                </div>

                <div className='fc-body'>
                    <p className='fc-tag'>{HERO.tagline}</p>
                    <div className='fc-act' id={JOIN_ELEMENT_ID}>
                        <JoinButton from='hero' />
                        <a className='fc-link' href={`#${SAMPLE_ELEMENT_ID}`}>
                            <PlayTriangle />
                            {HERO.watchLink}
                        </a>
                    </div>
                    <motion.ul
                        className='fc-bill'
                        aria-label='Sensei Review in one line'
                        initial={reduce ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.5, delay: 0.6 }}
                    >
                        {HERO.billing.map((item) => (
                            <li key={item}>{item}</li>
                        ))}
                    </motion.ul>
                    <p className='fc-sub'>{HERO.sub}</p>
                    <ul className='fc-under' aria-label='Also every week'>
                        {HERO.undercard.map((item) => (
                            <li key={item.name}>
                                <span>{item.name}</span>
                                <span>{item.when}</span>
                            </li>
                        ))}
                    </ul>
                </div>

                <div className='fc-pair'>
                    <Portrait />
                    <Scoresheet />
                </div>
            </div>
        </section>
    );
}
