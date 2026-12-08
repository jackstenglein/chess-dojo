'use client';

import { useEffect, useState } from 'react';
import { CALENDAR } from '../../content/calendar';
import type { TeamName } from '../../content/shared';
import { useReveal } from '../../motion';
import s from '../../page.module.css';
import type { Week } from '../../schedule/buildWeek';
import c from './calendar.module.css';
import {
    EventDetail,
    eventName,
    EventText,
    nowIndex,
    NowMarker,
    order,
    teamAccent,
    teamOf,
} from './eventParts';

/** Columns whose details open to the right. The rest open to the left, to stay on the page. */
const OPENS_RIGHT = 4;

/** The open event. Hover and keyboard focus open it for as long as they last; a click pins it. */
interface Open {
    id: string;
    pinned: boolean;
}

/**
 * Desktop: the week as a Monday-to-Sunday grid. Each day lists every event in time order as a
 * compact entry, and today carries the "now" line. An entry lifts and its details open beside
 * it on hover, focus or click. `lit` is the team under the pointer in the rows above: its calls
 * stay bright and the rest step back. The days enter one after another, once.
 */
export function WeekGrid({ week, now, lit }: { week: Week; now: number; lit: TeamName | null }) {
    const [open, setOpen] = useState<Open | null>(null);
    const root = useReveal<HTMLOListElement>();
    const pinned = open?.pinned ?? false;

    // A pinned event closes on a press anywhere outside it.
    useEffect(() => {
        if (!pinned) {
            return;
        }
        const onPress = (event: PointerEvent) => {
            const slot = root.current?.querySelector('[data-open="true"]');
            if (!slot?.contains(event.target as Node)) {
                setOpen(null);
            }
        };
        document.addEventListener('pointerdown', onPress);
        return () => document.removeEventListener('pointerdown', onPress);
    }, [pinned, root]);

    const show = (id: string) =>
        setOpen((current) => (current?.id === id ? current : { id, pinned: false }));
    const hide = (id: string) =>
        setOpen((current) => (current?.id === id && !current.pinned ? null : current));
    const toggle = (id: string) =>
        setOpen((current) => (current?.id === id && current.pinned ? null : { id, pinned: true }));

    return (
        <ol
            ref={root}
            className={c.grid}
            data-lit={lit !== null}
            onKeyDown={(event) => event.key === 'Escape' && setOpen(null)}
        >
            {week.days.map((day, col) => {
                const nowAt = nowIndex(day, now);
                return (
                    <li key={day.date} className={c.day} data-chunk>
                        <h3
                            className={c.dayHead}
                            data-today={day.isToday}
                            aria-current={day.isToday ? 'date' : undefined}
                        >
                            <span>{day.weekday}</span>
                            <b>{day.dayOfMonth}</b>
                        </h3>
                        <ul className={c.events}>
                            {day.entries.map((entry, i) => {
                                const isOpen = open?.id === entry.id;
                                const team = teamOf(entry);
                                return (
                                    <li
                                        key={entry.id}
                                        className={c.slot}
                                        style={{ ...order(i), ...teamAccent(team) }}
                                        data-open={isOpen}
                                        data-lit={lit !== null && team === lit}
                                    >
                                        <button
                                            type='button'
                                            className={`${c.event} ${s.press}`}
                                            aria-label={eventName(entry)}
                                            aria-expanded={isOpen}
                                            onPointerEnter={(event) =>
                                                event.pointerType === 'mouse' && show(entry.id)
                                            }
                                            onPointerLeave={() => hide(entry.id)}
                                            onFocus={(event) =>
                                                event.currentTarget.matches(':focus-visible') &&
                                                show(entry.id)
                                            }
                                            onBlur={() => hide(entry.id)}
                                            onClick={() => toggle(entry.id)}
                                        >
                                            <EventText entry={entry} />
                                        </button>
                                        {isOpen && (
                                            <div
                                                className={c.pop}
                                                data-side={col < OPENS_RIGHT ? 'right' : 'left'}
                                                data-pinned={open.pinned}
                                            >
                                                <EventDetail entry={entry} full />
                                            </div>
                                        )}
                                    </li>
                                );
                            })}
                            {nowAt !== undefined && (
                                <NowMarker now={now} timeZone={week.timeZone} slot={nowAt} />
                            )}
                        </ul>
                        {day.entries.length === 0 && <p className={c.empty}>{CALENDAR.empty}</p>}
                    </li>
                );
            })}
        </ol>
    );
}
