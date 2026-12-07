'use client';

// "Tale of the tape": three corners weighed row by row, printed on newsprint. A real table on
// desktop; on a phone every row stacks into its own card with the three corners under it.

import { motion } from 'motion/react';
import { COMPARISON } from '../content';
import {
    CONDENSED,
    Diamond,
    DISPLAY,
    grain,
    INK,
    NEWSPRINT,
    ORANGE,
    PUNCH,
    useStill,
} from './fightCard';

const css = `
.fc-news { position:relative; background:${NEWSPRINT}; color:${INK}; }
.fc-news:after { content:''; position:absolute; inset:0; background-image:${grain(0.22, 23)}; mix-blend-mode:multiply; pointer-events:none; }
.fc-tape { padding:56px 0 64px; }
.fc-tape-eyebrow { display:flex; align-items:center; gap:12px; margin:0; padding:9px 0; border-top:3px solid ${INK}; border-bottom:1px solid ${INK}; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; text-transform:uppercase; }
.fc-tape-h2 { margin:18px 0 0; font-family:${DISPLAY}; font-weight:400; text-transform:uppercase; font-size:56px; line-height:.9; letter-spacing:-0.01em; text-wrap:balance; }
.fc-tape-intro { margin:18px 0 0; max-width:36em; font-size:18px; line-height:1.55; color:#2A1C10; }
.sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }

.fc-tape table { width:100%; margin-top:34px; border-collapse:collapse; }
.fc-tape thead { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0,0,0,0); }
.fc-tape tbody, .fc-tape tr, .fc-tape th, .fc-tape td { display:block; }
.fc-tape tbody tr { border-top:3px solid ${INK}; padding:14px 0 18px; transform-origin:left center; }
.fc-tape tbody tr + tr { margin-top:14px; }
.fc-tape tbody th { margin:0 0 10px; font-family:${CONDENSED}; font-weight:600; font-size:22px; line-height:1.1; letter-spacing:.03em; text-transform:uppercase; text-align:left; }
.fc-tape td { display:grid; grid-template-columns:8.5em 1fr; gap:12px; align-items:start; padding:10px 0; border-top:1px solid rgba(23,17,12,.35); font-size:18px; line-height:1.4; }
.fc-tape td:before { content:attr(data-corner); padding-top:3px; font-family:${CONDENSED}; font-weight:600; font-size:14px; letter-spacing:.12em; text-transform:uppercase; }
.fc-tape td.is-sensei { background:${ORANGE}; margin:0 -10px; padding:10px; border-top-color:${INK}; }
.fc-tape td.is-win .fc-tape-says { font-weight:700; }
.fc-tape-stamp { display:inline-flex; align-items:center; gap:6px; margin:0 0 6px; padding:3px 9px 2px; background:${INK}; color:${NEWSPRINT}; font-family:${CONDENSED}; font-weight:600; font-size:14px; letter-spacing:.16em; text-transform:uppercase; transform:rotate(-3deg); width:max-content; }
.fc-tape td.is-sensei .fc-tape-stamp { color:${ORANGE}; }
.fc-tape-cell { display:flex; flex-direction:column; align-items:flex-start; }
.fc-tape-foot { margin:22px 0 0; padding-top:10px; border-top:3px double ${INK}; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.1em; text-transform:uppercase; color:#3A2A1A; }

@media (min-width: 900px) {
  .fc-tape { padding:96px 0 104px; }
  .fc-tape-head { display:grid; grid-template-columns:minmax(0,1.3fr) minmax(0,1fr); gap:20px 56px; align-items:end; }
  .fc-tape-eyebrow { grid-column:1 / -1; font-size:17px; }
  .fc-tape-h2 { margin:0; font-size:104px; }
  .fc-tape-intro { margin:0 0 8px; }
  .fc-tape table { display:table; margin-top:56px; table-layout:fixed; }
  .fc-tape thead { position:static; width:auto; height:auto; overflow:visible; clip:auto; display:table-header-group; }
  .fc-tape tbody { display:table-row-group; }
  .fc-tape tr { display:table-row; }
  .fc-tape th, .fc-tape td { display:table-cell; vertical-align:top; }
  .fc-tape thead th { padding:0 22px 16px; text-align:left; border-bottom:3px solid ${INK}; }
  .fc-tape thead th:first-child { width:24%; padding-left:0; }
  .fc-tape thead th.is-sensei { background:${ORANGE}; padding-top:20px; }
  .fc-tape-corner { display:block; font-family:${DISPLAY}; font-weight:400; font-size:46px; line-height:.92; text-transform:uppercase; letter-spacing:-0.005em; }
  .fc-tape-weight { display:block; margin-top:8px; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; text-transform:uppercase; }
  .fc-tape-round { display:block; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; text-transform:uppercase; color:#5A4530; }
  .fc-tape tbody tr { border-top:0; padding:0; }
  .fc-tape tbody tr + tr { margin-top:0; }
  .fc-tape tbody th { margin:0; padding:22px 22px 22px 0; font-size:24px; border-bottom:1px solid rgba(23,17,12,.45); }
  .fc-tape td { display:table-cell; padding:22px; border-top:0; border-bottom:1px solid rgba(23,17,12,.45); font-size:19px; }
  .fc-tape td:before { content:none; }
  .fc-tape td.is-sensei { margin:0; padding:22px; border-bottom-color:${INK}; }
  .fc-tape tbody tr:last-child > * { border-bottom:3px solid ${INK}; }
  .fc-tape-stamp { font-size:15px; margin-bottom:10px; }
}
`;

export function Comparison() {
    const reduce = useStill();
    const { corners, rows } = COMPARISON;

    return (
        <section className='fc-news' aria-labelledby='fc-tape-title' id='compare'>
            <style>{css}</style>
            <div className='fc-wrap'>
                <div className='fc-tape'>
                    <div className='fc-tape-head'>
                        <p className='fc-tape-eyebrow'>
                            <Diamond />
                            {COMPARISON.eyebrow}
                        </p>
                        <h2 className='fc-tape-h2' id='fc-tape-title'>
                            {COMPARISON.heading}
                        </h2>
                        <p className='fc-tape-intro'>{COMPARISON.intro}</p>
                    </div>

                    <table>
                        <caption className='sr-only'>{COMPARISON.caption}</caption>
                        <thead>
                            <tr>
                                <th scope='col'>
                                    <span className='fc-tape-round'>The rows</span>
                                </th>
                                {corners.map((corner) => (
                                    <th
                                        key={corner.id}
                                        scope='col'
                                        className={corner.id === 'sensei' ? 'is-sensei' : undefined}
                                    >
                                        <span className='fc-tape-corner'>{corner.name}</span>
                                        <span className='fc-tape-weight'>{corner.weight}</span>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row, i) => (
                                <motion.tr
                                    key={row.label}
                                    initial={reduce ? false : { opacity: 0, x: -28, skewX: -8 }}
                                    whileInView={{ opacity: 1, x: 0, skewX: 0 }}
                                    viewport={{ once: true, margin: '0px 0px -12% 0px' }}
                                    transition={{ duration: 0.55, ease: PUNCH, delay: i * 0.06 }}
                                >
                                    <th scope='row'>{row.label}</th>
                                    {corners.map((corner) => {
                                        const wins = row.winner === corner.id;
                                        return (
                                            <td
                                                key={corner.id}
                                                data-corner={corner.name}
                                                className={
                                                    [
                                                        corner.id === 'sensei' ? 'is-sensei' : '',
                                                        wins ? 'is-win' : '',
                                                    ]
                                                        .filter(Boolean)
                                                        .join(' ') || undefined
                                                }
                                            >
                                                <span className='fc-tape-cell'>
                                                    {wins && (
                                                        <span className='fc-tape-stamp'>
                                                            {COMPARISON.winLabel}
                                                        </span>
                                                    )}
                                                    <span className='fc-tape-says'>
                                                        {row.cells[corner.id]}
                                                    </span>
                                                </span>
                                            </td>
                                        );
                                    })}
                                </motion.tr>
                            ))}
                        </tbody>
                    </table>

                    <p className='fc-tape-foot'>{COMPARISON.footnote}</p>
                </div>
            </div>
        </section>
    );
}
