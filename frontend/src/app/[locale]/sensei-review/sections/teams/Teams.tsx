'use client';

import { CSSProperties } from 'react';
import { ANCHORS, REVIEW_TEAMS } from '../../content/shared';
import { PORTRAIT_PATH, TEAMS } from '../../content/teams';
import { chunkDelay, useReveal } from '../../motion';
import s from '../../page.module.css';
import { teamVar } from '../../palette';
import { Section, SectionHeading, SectionProps } from '../../ui';
import t from './teams.module.css';

type Team = (typeof REVIEW_TEAMS)[number];

/** One stretch of the rating line and the teams at that level. Two teams can share a band. */
interface Band {
    band: string;
    /** Printed at the start of the stretch: the band's lower end. */
    tick: string;
    /** Position of the band's first team among all six. */
    start: number;
    teams: Team[];
}

const BANDS = REVIEW_TEAMS.reduce<Band[]>((bands, team, index) => {
    const last = bands.at(-1);
    if (last?.band === team.band) {
        last.teams.push(team);
    } else {
        bands.push({
            band: team.band,
            tick: team.to === undefined ? team.band : String(team.from),
            start: index,
            teams: [team],
        });
    }
    return bands;
}, []);

/** The portrait is 190px wide in the row of six, 200px in the list, and 40% of a phone's width. */
const SIZES = '(min-width: 1120px) 190px, (min-width: 600px) 200px, 40vw';

const srcSet = (portrait: string, format: 'avif' | 'webp') =>
    [200, 400]
        .map((width) => `${PORTRAIT_PATH}/${portrait}-${width}.${format} ${width}w`)
        .join(', ');

/**
 * A team's place in the line-up and its colour, for its card and its stretch of the line.
 * `--i` is its place among all six and `--j` its place in its band. The two delays are its
 * turn in the deal: among all six in the row, and within its band in the list, where each band
 * plays by itself. The stylesheet picks the one for the layout.
 */
const place = (team: Team, index: number, inBand: number) =>
    ({
        '--accent': teamVar(team.name),
        '--i': index,
        '--j': inBand,
        '--at-row': `${chunkDelay(index)}ms`,
        '--at-list': `${chunkDelay(inBand)}ms`,
    }) as CSSProperties;

function TeamCard({ team, style }: { team: Team; style: CSSProperties }) {
    const namesake = TEAMS.namesakes[team.name];
    return (
        <div role='listitem' className={t.card} style={style}>
            <figure className={t.portrait}>
                <picture>
                    <source
                        type='image/avif'
                        srcSet={srcSet(namesake.portrait, 'avif')}
                        sizes={SIZES}
                    />
                    {/* Ready-made files at 1x and 2x on the static path: next/image adds nothing. */}
                    <img
                        src={`${PORTRAIT_PATH}/${namesake.portrait}-400.webp`}
                        srcSet={srcSet(namesake.portrait, 'webp')}
                        sizes={SIZES}
                        alt={namesake.name}
                        width={400}
                        height={500}
                        loading='lazy'
                        decoding='async'
                    />
                </picture>
            </figure>
            <div className={t.title}>
                <h3 className={s.h3}>{team.name}</h3>
                <p className={t.bandLabel}>{team.band}</p>
            </div>
            {TEAMS.showNamesakeLines && (
                <p className={`${s.body} ${t.namesake}`}>
                    <b>{namesake.name}</b>
                    {namesake.line}
                </p>
            )}
        </div>
    );
}

/**
 * A band plays its entrance once, the first time it scrolls into view: its cards are dealt,
 * then its stretch of the line draws in the team's colour and lights the band. In the row all
 * four bands come into view together, so the six cards are dealt as one hand, in rating order.
 * A band that was never armed (no script, reduced motion, already on screen) is at rest.
 */
function BandGroup({ band }: { band: Band }) {
    const ref = useReveal<HTMLDivElement>({ threshold: 0.3 });
    return (
        <div
            ref={ref}
            className={t.band}
            style={{ '--start': band.start, '--span': band.teams.length } as CSSProperties}
        >
            <div className={t.scale} aria-hidden>
                <span className={t.tick}>{band.tick}</span>
                <span className={t.track}>
                    {band.teams.map((team, index) => (
                        <i key={team.name} style={place(team, band.start + index, index)} />
                    ))}
                </span>
            </div>
            <div className={t.cards}>
                {band.teams.map((team, index) => (
                    <TeamCard
                        key={team.name}
                        team={team}
                        style={place(team, band.start + index, index)}
                    />
                ))}
            </div>
        </div>
    );
}

/**
 * The six review teams on one rating line, each in its own colour: its stretch of the line,
 * the edge of its portrait and its band. Nothing here is a button: staff place members.
 */
export function Teams({ ground }: SectionProps) {
    return (
        <Section id={ANCHORS.teams} ground={ground}>
            <SectionHeading id={ANCHORS.teams} title={TEAMS.headline} intro={TEAMS.intro} />
            <div role='list' className={t.lineup}>
                {BANDS.map((band) => (
                    <BandGroup key={band.band} band={band} />
                ))}
            </div>
            <p className={`${s.body} ${t.footnote}`}>{TEAMS.footnote}</p>
        </Section>
    );
}
