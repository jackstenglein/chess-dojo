'use client';

// Schedule: a printed fight-week calendar on newsprint. Every workshop and every team's review
// call this week, in the visitor's own time zone. Events stamp in day by day.

import { motion } from 'motion/react';
import { useState } from 'react';
import { SCHEDULE, SCHEDULE_ELEMENT_ID } from '../content';
import type { Week, WeekEntry } from '../schedule/buildWeek';
import { useWeek } from '../schedule/useWeek';
import { CONDENSED, DISPLAY, grain, INK, NEWSPRINT, ORANGE, PUNCH, useStill } from './fightCard';

const css = `
.fc-news { position:relative; background:${NEWSPRINT}; color:${INK}; }
.fc-news:after { content:''; position:absolute; inset:0; background-image:${grain(0.22, 7)}; mix-blend-mode:multiply; pointer-events:none; }
.fs-sec { padding:56px 0 64px; }
.fs-kicker { margin:0; display:inline-flex; align-items:center; gap:12px; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; text-transform:uppercase; }
.fs-kicker:before { content:''; width:8px; height:8px; background:currentColor; transform:rotate(45deg); }
.fs-h2 { margin:8px 0 0; font-family:${DISPLAY}; font-weight:400; text-transform:uppercase; font-size:56px; line-height:.88; letter-spacing:-0.01em; }
.fs-sub { margin:16px 0 0; font-size:18px; line-height:1.55; max-width:36em; }
.fs-zone { margin:22px 0 0; padding:9px 0; border-top:3px solid ${INK}; border-bottom:1px solid ${INK}; display:flex; flex-wrap:wrap; gap:4px 14px; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; text-transform:uppercase; }
.fs-zone strong { font-weight:600; letter-spacing:.06em; }
.fs-note { margin:12px 0 0; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.08em; text-transform:uppercase; }
.fs-loading { min-height:420px; margin:18px 0 0; font-family:${CONDENSED}; font-weight:600; letter-spacing:.14em; text-transform:uppercase; font-size:15px; }

.fs-week { list-style:none; margin:18px 0 0; padding:0; display:grid; grid-template-columns:1fr; }
.fs-day { border-bottom:1px solid rgba(23,17,12,.45); padding:12px 0; display:grid; grid-template-columns:64px 1fr; gap:12px; align-items:start; }
.fs-day.empty { display:none; }
.fs-dayhead { display:flex; flex-direction:column; line-height:1; }
.fs-dayhead b { font-family:${CONDENSED}; font-weight:600; font-size:17px; letter-spacing:.14em; text-transform:uppercase; }
.fs-dayhead span { font-family:${DISPLAY}; font-size:34px; margin-top:4px; }
.fs-dayhead.today b:after { content:' · today'; letter-spacing:.08em; }
.fs-events { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:8px; }
.fs-rest { font-family:${CONDENSED}; font-weight:500; font-size:15px; letter-spacing:.1em; text-transform:uppercase; opacity:.55; padding-top:6px; }

.fs-ev { width:100%; display:grid; gap:2px; text-align:left; cursor:pointer; border-radius:0; padding:9px 11px 10px; font:inherit; transition:background .2s, color .2s; }
.fs-ev.review { background:${INK}; color:${NEWSPRINT}; border:2px solid ${INK}; }
.fs-ev.workshop { background:transparent; color:${INK}; border:2px solid ${INK}; }
.fs-ev[aria-pressed='true'].review { background:${ORANGE}; color:${INK}; }
.fs-ev[aria-pressed='true'].workshop { background:${ORANGE}; color:${INK}; }
.fs-ev small { font-family:${CONDENSED}; font-weight:600; font-size:13px; letter-spacing:.14em; text-transform:uppercase; }
.fs-ev strong { font-family:${DISPLAY}; font-weight:400; font-size:23px; line-height:1; text-transform:uppercase; letter-spacing:.005em; }
.fs-ev em { font-style:normal; font-family:${CONDENSED}; font-weight:600; font-size:16px; letter-spacing:.06em; }

.fs-detail { margin-top:22px; border-top:3px solid ${INK}; border-bottom:1px solid ${INK}; padding:14px 0 16px; display:grid; gap:6px; min-height:150px; }
.fs-detail p { margin:0; }
.fs-detail .k { font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; text-transform:uppercase; }
.fs-detail h3 { margin:0; font-family:${DISPLAY}; font-weight:400; font-size:36px; line-height:.95; text-transform:uppercase; }
.fs-detail .b { font-size:18px; line-height:1.55; max-width:38em; }

@media (min-width: 900px) {
  .fs-sec { padding:80px 0 96px; }
  .fs-h2 { font-size:104px; }
  .fs-zone { font-size:17px; }
  .fs-week { grid-template-columns:repeat(7, minmax(0,1fr)); border-top:3px solid ${INK}; border-bottom:3px solid ${INK}; margin-top:28px; }
  .fs-day, .fs-day.empty { display:flex; flex-direction:column; gap:10px; padding:12px 10px 18px; border-bottom:0; min-height:330px; }
  .fs-day + .fs-day { border-left:1px solid rgba(23,17,12,.45); }
  .fs-dayhead { flex-direction:row; align-items:baseline; justify-content:space-between; border-bottom:1px solid ${INK}; padding-bottom:8px; }
  .fs-dayhead span { font-size:38px; margin:0; }
  .fs-dayhead.today b:after { content:''; }
  .fs-dayhead.today { border-bottom:4px solid ${ORANGE}; padding-bottom:5px; }
  .fs-ev strong { font-size:21px; }
  .fs-detail { grid-template-columns:minmax(0,1fr) minmax(0,1.4fr); column-gap:40px; align-items:start; }
  .fs-detail .b { grid-column:2; grid-row:1 / span 3; }
  .fs-detail h3 { font-size:48px; }
}
`;

/** Events stamp in day by day once the week enters the screen. */
const stamp = (delay: number) => ({
    hidden: { opacity: 0, scale: 1.7, rotate: -7 },
    shown: {
        opacity: 1,
        scale: 1,
        rotate: 0,
        transition: { duration: 0.42, ease: PUNCH, delay },
    },
});

function entryTitle(entry: WeekEntry) {
    return entry.kind === 'review' ? `Team ${entry.team}` : entry.topic;
}

function entryMeta(entry: WeekEntry) {
    if (entry.kind === 'review') {
        return `Rating ${SCHEDULE.teamBands[entry.team ?? ''] ?? ''}`.trim();
    }
    return entry.level ? `Level ${entry.level}` : SCHEDULE.workshop.allLevels;
}

function Detail({ entry }: { entry: WeekEntry }) {
    const copy = entry.kind === 'review' ? SCHEDULE.review : SCHEDULE.workshop;
    return (
        <div className='fs-detail' aria-live='polite' data-testid='schedule-detail'>
            <p className='k'>
                {copy.kind} · {entry.weekdayLong} {entry.time}
            </p>
            <h3>{entry.kind === 'review' ? `Team ${entry.team} review call` : entry.topic}</h3>
            <p className='k'>{entryMeta(entry)}</p>
            <p className='b'>{copy.body}</p>
        </div>
    );
}

function Calendar({ week }: { week: Week }) {
    const reduce = useStill();
    const all = week.days.flatMap((day) => day.entries);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const selected = all.find((entry) => entry.id === selectedId) ?? all[0];

    return (
        <>
            <motion.ol
                className='fs-week'
                aria-label='This week'
                initial={reduce ? false : 'hidden'}
                whileInView='shown'
                viewport={{ once: true, amount: 0.15 }}
            >
                {week.days.map((day, dayIndex) => (
                    <li key={day.date} className={`fs-day${day.entries.length ? '' : ' empty'}`}>
                        <div className={`fs-dayhead${day.isToday ? ' today' : ''}`}>
                            <b>{day.weekday}</b>
                            <span>{day.dayOfMonth}</span>
                        </div>
                        {day.entries.length ? (
                            <ul className='fs-events'>
                                {day.entries.map((entry, index) => (
                                    <motion.li
                                        key={entry.id}
                                        variants={stamp(dayIndex * 0.16 + index * 0.07)}
                                    >
                                        <button
                                            type='button'
                                            className={`fs-ev ${entry.kind}`}
                                            aria-pressed={entry.id === selected?.id}
                                            onClick={() => setSelectedId(entry.id)}
                                        >
                                            <small>
                                                {entry.kind === 'review'
                                                    ? SCHEDULE.review.kind
                                                    : SCHEDULE.workshop.kind}
                                            </small>
                                            <strong>{entryTitle(entry)}</strong>
                                            <em>{entry.time}</em>
                                        </button>
                                    </motion.li>
                                ))}
                            </ul>
                        ) : (
                            <p className='fs-rest'>{SCHEDULE.restDay}</p>
                        )}
                    </li>
                ))}
            </motion.ol>
            {selected && <Detail key={selected.id} entry={selected} />}
        </>
    );
}

export function Schedule() {
    const week = useWeek();

    return (
        <section id={SCHEDULE_ELEMENT_ID} className='fc-news fs-sec' aria-labelledby='fs-title'>
            <style>{css}</style>
            <div className='fc-wrap'>
                <p className='fs-kicker'>{SCHEDULE.kicker}</p>
                <h2 id='fs-title' className='fs-h2'>
                    {SCHEDULE.headline}
                </h2>
                <p className='fs-sub'>{SCHEDULE.sub}</p>
                {week ? (
                    <>
                        <p className='fs-zone'>
                            <span>{SCHEDULE.zonePrefix}:</span>
                            <strong>
                                {week.timeZone.replace(/_/g, ' ')} ({week.zoneLabel})
                            </strong>
                        </p>
                        {week.source === 'static' && (
                            <p className='fs-note'>{SCHEDULE.fallbackNote}</p>
                        )}
                        <Calendar week={week} />
                    </>
                ) : (
                    <p className='fs-loading' role='status'>
                        {SCHEDULE.loading}
                    </p>
                )}
            </div>
        </section>
    );
}
