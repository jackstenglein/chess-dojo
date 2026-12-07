'use client';

// Pricing: two bout cards. Sensei Review is the main event on orange stock, Workshops the
// co-main on newsprint. One monthly/yearly toggle drives both cards and every other button.

import { motion, useInView } from 'motion/react';
import { useRef } from 'react';
import { Interval, PageOffer, PRICING, PRICING_ELEMENT_ID } from '../content';
import { useJoin } from '../join';
import {
    CONDENSED,
    Diamond,
    DISPLAY,
    INK,
    JoinButton,
    NEWSPRINT,
    ORANGE,
    PUNCH,
    STOCK_BLACK,
    useStill,
} from './fightCard';

const css = `
.fc-pr { padding:56px 0 64px; }
.fc-pr-head { display:flex; flex-direction:column; gap:18px; margin-bottom:30px; }
.fc-pr-eyebrow { margin:0; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; text-transform:uppercase; color:${ORANGE}; }
.fc-pr-h2 { margin:0; font-family:${DISPLAY}; font-weight:400; text-transform:uppercase; font-size:56px; line-height:.9; letter-spacing:-0.01em; }
.fc-pr-toggle { display:inline-grid; grid-template-columns:1fr 1fr; border:2px solid ${NEWSPRINT}; margin:0; padding:0; min-width:0; align-self:flex-start; }
.fc-pr-toggle legend { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); }
.fc-pr-toggle label { position:relative; display:flex; align-items:center; justify-content:center; gap:8px; min-height:48px; padding:8px 20px; cursor:pointer; font-family:${CONDENSED}; font-weight:600; font-size:18px; letter-spacing:.1em; text-transform:uppercase; color:${NEWSPRINT}; }
.fc-pr-toggle label small { font-size:13px; letter-spacing:.08em; opacity:.8; }
.fc-pr-toggle input { position:absolute; inset:0; opacity:0; margin:0; cursor:pointer; }
.fc-pr-toggle label:has(input:checked) { background:${ORANGE}; color:${INK}; }
.fc-pr-toggle label:has(input:focus-visible) { outline:3px solid ${NEWSPRINT}; outline-offset:3px; }
.fc-pr-cards { display:grid; grid-template-columns:1fr; gap:22px; }
.fc-bout { position:relative; display:flex; flex-direction:column; padding:26px 20px 24px; border:3px solid ${INK}; }
.fc-bout.main { background:${ORANGE}; color:${INK}; padding-top:64px; }
.fc-bout.co { background:${NEWSPRINT}; color:${INK}; }
.fc-bout-bill { display:flex; align-items:center; gap:12px; margin:0 0 12px; padding-bottom:8px; border-bottom:1px solid ${INK}; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; text-transform:uppercase; }
.fc-bout-name { margin:0; font-family:${DISPLAY}; font-weight:400; text-transform:uppercase; font-size:52px; line-height:.9; letter-spacing:-0.005em; }
.fc-bout.co .fc-bout-name { font-size:42px; }
.fc-bout-pitch { margin:12px 0 0; font-size:18px; line-height:1.5; max-width:30em; }
.fc-purse { display:flex; align-items:baseline; gap:10px; margin:20px 0 4px; padding-top:14px; border-top:3px solid ${INK}; }
.fc-purse-num { font-family:${DISPLAY}; font-size:84px; line-height:.9; }
.fc-bout.co .fc-purse-num { font-size:64px; }
.fc-purse-per { font-family:${CONDENSED}; font-weight:600; font-size:20px; letter-spacing:.1em; text-transform:uppercase; }
.fc-purse-note { margin:0; padding-bottom:12px; border-bottom:1px solid ${INK}; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.12em; text-transform:uppercase; }
.fc-bout ul { list-style:none; margin:4px 0 22px; padding:0; flex:1; }
.fc-bout li { display:flex; align-items:baseline; gap:12px; padding:9px 0; border-bottom:1px solid rgba(23,17,12,.35); font-size:18px; line-height:1.4; }
.fc-bout li svg { flex:none; transform:translateY(-1px); }
.fc-bout .fc-btn { width:100%; }
.fc-bout.main .fc-btn { background:${INK}; color:${NEWSPRINT}; }
.fc-bout.main .fc-btn:hover { background:${NEWSPRINT}; color:${INK}; }
.fc-bout.co .fc-btn { background:${STOCK_BLACK}; color:${NEWSPRINT}; }
.fc-bout.co .fc-btn:hover { background:${ORANGE}; color:${INK}; }
.fc-bout-note { margin:0; min-height:56px; display:flex; align-items:center; font-family:${CONDENSED}; font-weight:600; font-size:20px; letter-spacing:.06em; text-transform:uppercase; border-top:3px solid ${INK}; }
.fc-seal { position:absolute; top:-26px; right:16px; display:flex; align-items:center; justify-content:center; width:78px; height:78px; border-radius:50%; background:${INK}; color:${ORANGE}; text-align:center; font-family:${CONDENSED}; font-weight:600; font-size:13px; line-height:1.05; letter-spacing:.12em; text-transform:uppercase; box-shadow:0 0 0 4px ${ORANGE}, 0 0 0 6px ${INK}; }
.fc-pr-foot { margin:22px 0 0; font-size:15px; line-height:1.5; color:${NEWSPRINT}; opacity:.8; max-width:44em; }

@media (min-width: 900px) {
  .fc-pr { padding:96px 0 104px; }
  .fc-pr-head { flex-direction:row; align-items:flex-end; justify-content:space-between; margin-bottom:56px; }
  .fc-pr-h2 { font-size:104px; }
  .fc-pr-toggle { align-self:auto; }
  .fc-pr-cards { grid-template-columns:1.35fr 1fr; gap:32px; align-items:start; }
  .fc-bout { padding:40px 40px 36px; }
  .fc-bout.co { margin-top:72px; }
  .fc-bout-name { font-size:88px; }
  .fc-bout.co .fc-bout-name { font-size:60px; }
  .fc-purse-num { font-size:128px; }
  .fc-bout.co .fc-purse-num { font-size:88px; }
  .fc-seal { top:-40px; right:32px; width:110px; height:110px; font-size:16px; }
}
`;

const usd = (value: number) => `$${value.toLocaleString('en-US')}`;

function Purse({ offer, interval }: { offer: PageOffer; interval: Interval }) {
    const perMonth = offer.price[interval];
    const saving = (offer.price.month - offer.price.year) * 12;
    return (
        <>
            <p className='fc-purse'>
                <span className='fc-purse-num'>{usd(perMonth)}</span>
                <span className='fc-purse-per'>/ month</span>
            </p>
            <p className='fc-purse-note'>
                {interval === 'year'
                    ? `Billed ${usd(perMonth * 12)} once a year`
                    : `Billed monthly. ${usd(offer.price.year)}/mo billed yearly saves ${usd(saving)}`}
            </p>
        </>
    );
}

function Includes({ items }: { items: string[] }) {
    return (
        <ul>
            {items.map((item) => (
                <li key={item}>
                    <Diamond />
                    {item}
                </li>
            ))}
        </ul>
    );
}

function MainEvent({ interval }: { interval: Interval }) {
    const { mode } = useJoin();
    const reduce = useStill();
    const { offer, billing, pitch, includes } = PRICING.mainEvent;
    // The seal stamps once the card is on screen. Its own box sticks out of the card, so it
    // follows the card rather than watching itself.
    const card = useRef<HTMLElement>(null);
    const stamped = useInView(card, { once: true, amount: 0.2 });
    return (
        <article className='fc-bout main' aria-labelledby='fc-bout-main' ref={card}>
            <motion.span
                className='fc-seal'
                aria-hidden
                initial={reduce ? false : { scale: 2, rotate: -30, opacity: 0 }}
                animate={stamped || reduce ? { scale: 1, rotate: -8, opacity: 1 } : undefined}
                transition={{ type: 'spring', stiffness: 370, damping: 14 }}
            >
                Main
                <br />
                event
            </motion.span>
            <p className='fc-bout-bill'>
                {billing}
                <Diamond />
                Weekly review call
            </p>
            <h3 className='fc-bout-name' id='fc-bout-main'>
                {offer.name}
            </h3>
            <p className='fc-bout-pitch'>{pitch}</p>
            <Purse offer={offer} interval={interval} />
            <Includes items={includes} />
            {mode === 'current' ? (
                <p className='fc-bout-note'>{PRICING.currentPlan}</p>
            ) : (
                <JoinButton from='pricing' offer={offer} />
            )}
        </article>
    );
}

function CoMain({ interval }: { interval: Interval }) {
    const { mode } = useJoin();
    const { offer, billing, pitch, includes, cta, memberNote } = PRICING.coMain;
    return (
        <article className='fc-bout co' aria-labelledby='fc-bout-co'>
            <p className='fc-bout-bill'>
                {billing}
                <Diamond />
                Live workshops
            </p>
            <h3 className='fc-bout-name' id='fc-bout-co'>
                {offer.name}
            </h3>
            <p className='fc-bout-pitch'>{pitch}</p>
            <Purse offer={offer} interval={interval} />
            <Includes items={includes} />
            {mode === 'current' ? (
                <p className='fc-bout-note'>{memberNote}</p>
            ) : (
                <JoinButton from='pricing-workshops' offer={offer} label={cta} />
            )}
        </article>
    );
}

function IntervalToggle() {
    const { interval, setInterval } = useJoin();
    const { label, month, year } = PRICING.toggle;
    const saving = (PRICING.mainEvent.offer.price.month - PRICING.mainEvent.offer.price.year) * 12;
    return (
        <fieldset className='fc-pr-toggle'>
            <legend>{label}</legend>
            {(['month', 'year'] as const).map((value) => (
                <label key={value}>
                    <input
                        type='radio'
                        name='fc-interval'
                        value={value}
                        checked={interval === value}
                        onChange={() => setInterval(value)}
                    />
                    {value === 'month' ? month : year}
                    {value === 'year' && <small>Save {usd(saving)}</small>}
                </label>
            ))}
        </fieldset>
    );
}

export function Pricing() {
    const { interval } = useJoin();
    const reduce = useStill();
    const punch = (delay: number) => ({
        initial: reduce ? false : { opacity: 0, y: 36, scale: 1.04 },
        whileInView: { opacity: 1, y: 0, scale: 1 },
        viewport: { once: true, margin: '-80px' },
        transition: { duration: 0.55, ease: PUNCH, delay },
    });

    return (
        <section className='fc-black fc-pr' id={PRICING_ELEMENT_ID} aria-labelledby='fc-pr-title'>
            <style>{css}</style>
            <div className='fc-wrap'>
                <div className='fc-pr-head'>
                    <div>
                        <p className='fc-pr-eyebrow'>{PRICING.eyebrow}</p>
                        <h2 className='fc-pr-h2' id='fc-pr-title'>
                            {PRICING.heading}
                        </h2>
                    </div>
                    <IntervalToggle />
                </div>
                <div className='fc-pr-cards'>
                    <motion.div {...punch(0)}>
                        <MainEvent interval={interval} />
                    </motion.div>
                    <motion.div {...punch(0.12)}>
                        <CoMain interval={interval} />
                    </motion.div>
                </div>
                <p className='fc-pr-foot'>{PRICING.footnote}</p>
            </div>
        </section>
    );
}
