'use client';

// Teams: the six review teams billed as an undercard on black stock. Halftone namesake prints
// on newsprint plates, the team name in Anton, the rating band as the weight class.
// Staff place members, so nothing here is clickable.

import { motion } from 'motion/react';
import Image from 'next/image';
import alekhine from '../assets/teams/alekhine-halftone.webp';
import anderssen from '../assets/teams/anderssen-halftone.webp';
import capablanca from '../assets/teams/capablanca-halftone.webp';
import lasker from '../assets/teams/lasker-halftone.webp';
import morphy from '../assets/teams/morphy-halftone.webp';
import steinitz from '../assets/teams/steinitz-halftone.webp';
import { TEAMS } from '../content';
import {
    CONDENSED,
    CREAM_DIM,
    DISPLAY,
    INK,
    NEWSPRINT,
    ORANGE,
    PUNCH,
    useStill,
} from './fightCard';

const PORTRAITS: Record<(typeof TEAMS.teams)[number]['name'], typeof morphy> = {
    Morphy: morphy,
    Anderssen: anderssen,
    Steinitz: steinitz,
    Lasker: lasker,
    Capablanca: capablanca,
    Alekhine: alekhine,
};

const SAME_LEVEL = new Set(['Anderssen', 'Steinitz']);

const css = `
.fc-teams { padding:56px 0 60px; }
.fc-teams-kicker { display:flex; align-items:center; gap:12px; margin:0 0 14px; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; text-transform:uppercase; color:${ORANGE}; }
.fc-teams-kicker:after { content:''; flex:1; height:1px; background:currentColor; opacity:.6; }
.fc-teams h2 { margin:0; font-family:${DISPLAY}; font-weight:400; text-transform:uppercase; font-size:56px; line-height:.9; letter-spacing:-0.01em; max-width:12em; text-wrap:balance; }
.fc-teams-lede { margin:18px 0 0; font-size:18px; line-height:1.55; color:${CREAM_DIM}; max-width:34em; }
.fc-card { list-style:none; margin:34px 0 0; padding:0; display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:26px 14px; border-top:3px solid ${NEWSPRINT}; padding-top:4px; }
.fc-fighter { position:relative; display:flex; flex-direction:column; padding-top:14px; }
.fc-plate { position:relative; margin:0; background:${NEWSPRINT}; aspect-ratio:4 / 5; overflow:hidden; }
.fc-plate img { display:block; width:100%; height:100%; object-fit:cover; }
.fc-credit { position:absolute; left:0; right:0; bottom:0; margin:0; padding:3px 6px; background:${INK}; color:${CREAM_DIM}; font-family:${CONDENSED}; font-weight:500; font-size:10px; line-height:1.25; letter-spacing:.06em; text-transform:uppercase; }
.fc-bout { position:absolute; top:22px; left:8px; z-index:1; font-family:${CONDENSED}; font-weight:600; font-size:12px; letter-spacing:.14em; text-transform:uppercase; background:${INK}; color:${NEWSPRINT}; padding:2px 6px; }
.fc-same { position:absolute; top:22px; right:8px; z-index:1; font-family:${CONDENSED}; font-weight:600; font-size:12px; letter-spacing:.12em; text-transform:uppercase; background:${ORANGE}; color:${INK}; padding:2px 6px; }
.fc-team { margin:10px 0 0; font-family:${DISPLAY}; font-weight:400; text-transform:uppercase; font-size:34px; line-height:.92; letter-spacing:-0.005em; }
.fc-team small { display:block; font-family:${CONDENSED}; font-weight:600; font-size:13px; letter-spacing:.14em; color:${CREAM_DIM}; margin-bottom:2px; }
.fc-weight { margin:8px 0 0; padding:6px 0 0; border-top:1px solid rgba(242,233,216,.45); display:flex; flex-direction:column; gap:2px; font-family:${CONDENSED}; font-weight:600; text-transform:uppercase; }
.fc-weight span:first-child { font-size:12px; letter-spacing:.14em; color:${CREAM_DIM}; }
.fc-weight span:last-child { white-space:nowrap; font-size:22px; letter-spacing:.04em; color:${ORANGE}; }
.fc-same-note { margin:26px 0 0; padding:10px 0; border-top:3px solid ${NEWSPRINT}; border-bottom:1px solid ${NEWSPRINT}; font-family:${CONDENSED}; font-weight:600; font-size:17px; letter-spacing:.06em; text-transform:uppercase; }
.fc-teams-foot { display:flex; flex-wrap:wrap; gap:6px 14px; margin:14px 0 0; padding:0; list-style:none; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; text-transform:uppercase; color:${CREAM_DIM}; }
.fc-teams-foot li { display:inline-flex; align-items:center; gap:14px; }
.fc-teams-foot li + li:before { content:''; width:8px; height:8px; background:${ORANGE}; transform:rotate(45deg); }

@media (min-width: 640px) {
  .fc-card { grid-template-columns:repeat(3, minmax(0,1fr)); }
}
@media (min-width: 900px) {
  .fc-teams { padding:96px 0 100px; }
  .fc-teams h2 { font-size:104px; }
  .fc-teams-lede { font-size:20px; }
  .fc-card { grid-template-columns:repeat(6, minmax(0,1fr)); gap:0 18px; margin-top:48px; }
  .fc-team { font-size:44px; }
  .fc-weight { flex-direction:row; justify-content:space-between; align-items:baseline; gap:8px; }
  .fc-credit { font-size:10.5px; }
  .fc-same-note { font-size:19px; }
  .fc-teams-foot { font-size:17px; gap:8px 22px; }
  .fc-teams-foot li { gap:22px; }
}
`;

export function Teams() {
    const reduce = useStill();

    return (
        <section className='fc-black fc-teams' aria-labelledby='fc-teams-heading'>
            <style>{css}</style>
            <div className='fc-wrap'>
                <p className='fc-teams-kicker'>{TEAMS.kicker}</p>
                <h2 id='fc-teams-heading'>{TEAMS.heading}</h2>
                <p className='fc-teams-lede'>{TEAMS.lede}</p>

                <ol className='fc-card'>
                    {TEAMS.teams.map((team, i) => (
                        <motion.li
                            key={team.name}
                            className='fc-fighter'
                            aria-label={`Team ${team.name}`}
                            initial={reduce ? false : { opacity: 0, y: 34, scale: 1.08, skewX: -8 }}
                            whileInView={{ opacity: 1, y: 0, scale: 1, skewX: 0 }}
                            viewport={{ once: true, amount: 0.3 }}
                            transition={{ duration: 0.55, ease: PUNCH, delay: i * 0.09 }}
                        >
                            <span className='fc-bout' aria-hidden>
                                Bout {i + 1}
                            </span>
                            {SAME_LEVEL.has(team.name) && (
                                <span className='fc-same' aria-hidden>
                                    Same level
                                </span>
                            )}
                            <figure className='fc-plate'>
                                <Image
                                    src={PORTRAITS[team.name]}
                                    alt={`${team.namesake}, namesake of Team ${team.name}, printed in halftone`}
                                    sizes='(min-width: 900px) 15vw, (min-width: 640px) 31vw, 46vw'
                                    loading='lazy'
                                />
                                <figcaption className='fc-credit'>
                                    {team.credit}. {TEAMS.creditSuffix}
                                </figcaption>
                            </figure>
                            <h3 className='fc-team'>
                                <small>Team</small>
                                {team.name}
                            </h3>
                            <p className='fc-weight'>
                                <span>{TEAMS.bandLabel}</span>
                                <span>{team.band}</span>
                            </p>
                        </motion.li>
                    ))}
                </ol>

                <p className='fc-same-note'>{TEAMS.sameLevelNote}</p>
                <ul className='fc-teams-foot'>
                    {TEAMS.footer.map((line) => (
                        <li key={line}>{line}</li>
                    ))}
                </ul>
            </div>
        </section>
    );
}
