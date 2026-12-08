'use client';

/** The pieces the team rows, the week grid and the day list share. */
import { DateTime } from 'luxon';
import { useEffect, useRef } from 'react';
import { CALENDAR } from '../../content/calendar';
import { REVIEW_TEAMS, TeamName } from '../../content/shared';
import { PORTRAIT_PATH, TEAMS } from '../../content/teams';
import { animateIn, DUR, EASES } from '../../motion';
import s from '../../page.module.css';
import { accent, teamVar } from '../../palette';
import type { WeekDay, WeekEntry, WeekEntryKind } from '../../schedule/buildWeek';
import c from './calendar.module.css';

const LABELS: Record<WeekEntryKind, string> = {
    workshop: CALENDAR.labels.workshop,
    'peer-review': CALENDAR.labels.peerReview,
    'sensei-review': CALENDAR.labels.senseiReview,
};

/** An event's `order` in its day, which leaves the even numbers free for the "now" line. */
export const order = (i: number) => ({ order: i * 2 + 1 });

/** The entry's review team, when it is one of the six. A workshop has none. */
export function teamOf(entry: WeekEntry): TeamName | undefined {
    return REVIEW_TEAMS.find((team) => team.name === entry.team)?.name;
}

/**
 * The team's colour as `--accent`, for the dot and the edge of its events. In the calendar the
 * team is the colour and the kind is the word. A workshop has no team and stays neutral.
 */
export function teamAccent(team: TeamName | undefined) {
    return team && accent(teamVar(team));
}

/** What a screen reader hears for an event: its day, time, kind and title. */
export function eventName(entry: WeekEntry): string {
    const name = `${entry.weekdayLong}, ${entry.time}, ${LABELS[entry.kind]}: ${entry.title}`;
    return entry.sensei ? `${name}, ${entry.sensei}` : name;
}

/** The rating range an event is for: the workshop's own, or the review team's band. */
function ratingRange(entry: WeekEntry): string | undefined {
    return entry.level ?? REVIEW_TEAMS.find((team) => team.name === entry.team)?.band;
}

function detailSentence(entry: WeekEntry): string | undefined {
    if (entry.kind === 'workshop') {
        return entry.sensei && CALENDAR.details.workshop.replace('{sensei}', entry.sensei);
    }
    return entry.kind === 'peer-review'
        ? CALENDAR.details.peerReview
        : CALENDAR.details.senseiReview;
}

/**
 * A day's events with the place of "now" among them: the index of the first event that has
 * not started. Only today has one.
 */
export function nowIndex(day: WeekDay, now: number): number | undefined {
    if (!day.isToday) {
        return undefined;
    }
    const next = day.entries.findIndex((entry) => entry.startMs > now);
    return next < 0 ? day.entries.length : next;
}

/**
 * The team's namesake, small: the 200 px file of the Teams section's portrait (about 6 KB),
 * from this site's own static path. Decorative here. The Teams section names it.
 */
export function Portrait({ team }: { team: TeamName }) {
    const file = `${PORTRAIT_PATH}/${TEAMS.namesakes[team].portrait}-200`;
    return (
        <picture className={c.portrait}>
            <source type='image/avif' srcSet={`${file}.avif`} />
            <img
                src={`${file}.webp`}
                alt=''
                width={200}
                height={250}
                loading='lazy'
                decoding='async'
            />
        </picture>
    );
}

/** A compact event: its time, a short title with the team's dot, and its kind in words. */
export function EventText({ entry }: { entry: WeekEntry }) {
    return (
        <span className={c.text}>
            <span className={c.time}>{entry.time}</span>
            <span className={c.title}>
                <i className={s.dot} aria-hidden />
                {entry.team ? `Team ${entry.team}` : entry.title}
            </span>
            <span className={c.label} data-kind={entry.kind}>
                {LABELS[entry.kind]}
            </span>
        </span>
    );
}

/**
 * What opens on hover or tap: the full title with its rating range, and what the call or
 * class is. `full` adds the team's namesake, the kind and the time, for a place that does not
 * already show them.
 */
export function EventDetail({ entry, full = false }: { entry: WeekEntry; full?: boolean }) {
    const range = ratingRange(entry);
    const sentence = detailSentence(entry);
    const team = teamOf(entry);
    return (
        <div className={c.detail}>
            <div className={c.detailHead}>
                {full && team && <Portrait team={team} />}
                <div>
                    {full && (
                        <p className={c.label} data-kind={entry.kind}>
                            {LABELS[entry.kind]}
                        </p>
                    )}
                    <p className={c.detailTitle}>
                        {entry.title}
                        {range && <span> {range}</span>}
                    </p>
                    {full && (
                        <p className={c.detailWhen}>
                            {entry.weekdayLong}, {entry.time}
                        </p>
                    )}
                </div>
            </div>
            {sentence && <p className={c.detailText}>{sentence}</p>}
        </div>
    );
}

/**
 * The "now" line, between the events that have started and the ones to come, with the time.
 * `slot` is the index of the next event; CSS `order` puts the line there, so it stays one
 * element as time passes. Its clock is read again with `now`, and when an event starts the
 * line slides past it. Under reduced motion it is simply in its new place.
 */
export function NowMarker({
    now,
    timeZone,
    slot,
}: {
    now: number;
    timeZone: string;
    slot: number;
}) {
    const ref = useRef<HTMLLIElement>(null);
    const lastTop = useRef<number | null>(null);

    useEffect(() => {
        const line = ref.current;
        if (!line) {
            return;
        }
        const top = line.offsetTop;
        const travel = lastTop.current === null ? 0 : lastTop.current - top;
        lastTop.current = top;
        if (travel !== 0) {
            animateIn(
                line,
                { transform: `translateY(${travel}px)` },
                { duration: DUR.show, easing: EASES.inOut },
            );
        }
    }, [slot]);

    const time = DateTime.fromMillis(now, { zone: timeZone }).setLocale('en-US').toFormat('h:mm a');
    return (
        <li ref={ref} className={c.now} style={{ order: slot * 2 }}>
            <span>{CALENDAR.now}</span>
            <time>{time}</time>
            <i aria-hidden />
        </li>
    );
}
