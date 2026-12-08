'use client';

import { KeyboardEvent, useId, useRef, useState } from 'react';
import { CALENDAR } from '../../content/calendar';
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

function Chevron() {
    return (
        <svg className={c.chevron} viewBox='0 0 20 20' aria-hidden>
            <path d='M5 7.5l5 5 5-5' />
        </svg>
    );
}

/**
 * Phone and tablet: a day picker and the list of the chosen day, every event of that day as a
 * compact row. It opens on today. A tap on an event opens its details under it. The picker and
 * the list enter once, one after the other.
 */
export function DayList({ week, now }: { week: Week; now: number }) {
    const [chosen, setChosen] = useState(() =>
        Math.max(
            0,
            week.days.findIndex((day) => day.isToday),
        ),
    );
    const [open, setOpen] = useState<string | null>(null);
    const tabs = useRef<(HTMLButtonElement | null)[]>([]);
    const root = useReveal<HTMLDivElement>();
    const id = useId();
    const day = week.days[chosen];
    const nowAt = nowIndex(day, now);

    const choose = (index: number) => {
        setChosen(index);
        setOpen(null);
    };

    // The picker is a tab list: the arrow keys move between days.
    const onKeyDown = (event: KeyboardEvent) => {
        const last = week.days.length - 1;
        const next = {
            ArrowLeft: chosen === 0 ? last : chosen - 1,
            ArrowRight: chosen === last ? 0 : chosen + 1,
            Home: 0,
            End: last,
        }[event.key];
        if (next !== undefined) {
            event.preventDefault();
            choose(next);
            tabs.current[next]?.focus();
        }
    };

    return (
        <div ref={root}>
            <div
                role='tablist'
                aria-label={CALENDAR.headline}
                className={c.picker}
                data-chunk='fade'
                onKeyDown={onKeyDown}
            >
                {week.days.map((pick, index) => (
                    <button
                        key={pick.date}
                        ref={(element) => {
                            tabs.current[index] = element;
                        }}
                        type='button'
                        role='tab'
                        id={`${id}-tab-${index}`}
                        className={`${c.pick} ${s.press}`}
                        aria-selected={index === chosen}
                        aria-controls={`${id}-panel`}
                        tabIndex={index === chosen ? 0 : -1}
                        data-today={pick.isToday}
                        data-empty={pick.entries.length === 0}
                        onClick={() => choose(index)}
                    >
                        <span>{pick.weekday}</span>
                        <b>{pick.dayOfMonth}</b>
                    </button>
                ))}
            </div>
            <div
                role='tabpanel'
                id={`${id}-panel`}
                aria-labelledby={`${id}-tab-${chosen}`}
                className={c.panel}
                data-chunk
            >
                {day.entries.length === 0 && <p className={c.empty}>{CALENDAR.empty}</p>}
                <ul key={day.date} className={c.rows}>
                    {day.entries.map((entry, i) => {
                        const isOpen = open === entry.id;
                        return (
                            <li
                                key={entry.id}
                                className={c.rowSlot}
                                style={{ ...order(i), ...teamAccent(teamOf(entry)) }}
                                data-ruled={i > 0 && nowAt !== i}
                            >
                                <button
                                    type='button'
                                    className={c.row}
                                    aria-label={eventName(entry)}
                                    aria-expanded={isOpen}
                                    onClick={() => setOpen(isOpen ? null : entry.id)}
                                >
                                    <EventText entry={entry} />
                                    <Chevron />
                                </button>
                                {isOpen && (
                                    <div className={c.rowDetail}>
                                        <div>
                                            <EventDetail entry={entry} />
                                        </div>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                    {nowAt !== undefined && (
                        <NowMarker now={now} timeZone={week.timeZone} slot={nowAt} />
                    )}
                </ul>
            </div>
        </div>
    );
}
