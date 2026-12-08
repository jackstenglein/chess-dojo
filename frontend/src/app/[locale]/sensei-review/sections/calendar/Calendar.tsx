'use client';

import { useEffect, useState } from 'react';
import { CALENDAR } from '../../content/calendar';
import { ANCHORS, TeamName } from '../../content/shared';
import { useMedia } from '../../motion';
import { useWeek } from '../../schedule/useWeek';
import { Section, SectionHeading, SectionProps } from '../../ui';
import c from './calendar.module.css';
import { DayList } from './DayList';
import { TeamTimes } from './TeamTimes';
import { WeekGrid } from './WeekGrid';

/** From this width the week is a seven-column grid. Below it, a day picker and a list. */
const GRID = '(min-width: 1024px)';
/** How often "now" is read again, so the line keeps its clock and its place. */
const NOW_EVERY_MS = 30_000;

function useNow() {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), NOW_EVERY_MS);
        return () => clearInterval(timer);
    }, []);
    return now;
}

/**
 * This week's ChessDojo calendar in the visitor's time zone, from the public calendar (one
 * GET). First the six review teams by rating, each with the day and time of its two calls.
 * Then the whole week: every workshop and every review call, with the "now" line on today.
 * If the calendar fails, or is a stage's own without the teams, the recorded production week
 * shows with a note. Each of the two views enters once, when it scrolls into view.
 */
export function Calendar({ ground }: SectionProps) {
    const week = useWeek();
    const wide = useMedia(GRID);
    const now = useNow();
    // The team under the pointer. Its two calls light up in the week grid.
    const [lit, setLit] = useState<TeamName | null>(null);

    return (
        <Section id={ANCHORS.calendar} ground={ground}>
            <SectionHeading
                id={ANCHORS.calendar}
                title={CALENDAR.headline}
                intro={CALENDAR.sentence}
            />
            {week && wide !== undefined ? (
                <>
                    <div className={c.notes}>
                        {week.isFallback && <p className={c.fallback}>{CALENDAR.fallbackNote}</p>}
                        <p className={c.zone}>
                            {CALENDAR.zoneLine.replace('{zone}', week.zoneLabel)}
                        </p>
                    </div>
                    <TeamTimes week={week} lit={lit} onLight={setLit} />
                    {wide ? (
                        <WeekGrid week={week} now={now} lit={lit} />
                    ) : (
                        <DayList week={week} now={now} />
                    )}
                </>
            ) : (
                <div className={c.skeleton} aria-busy='true' />
            )}
        </Section>
    );
}
