'use client';

import { CALENDAR } from '../../content/calendar';
import type { TeamName } from '../../content/shared';
import { TEAMS } from '../../content/teams';
import { useReveal } from '../../motion';
import s from '../../page.module.css';
import type { CallTime, Week } from '../../schedule/buildWeek';
import c from './calendar.module.css';
import { Portrait, teamAccent } from './eventParts';

/** One of a team's two weekly calls: its kind, then the day and time in the visitor's zone. */
function Call({ label, call, column }: { label: string; call?: CallTime; column: 1 | 2 }) {
    if (!call) {
        return null;
    }
    return (
        <div className={c.call} data-column={column}>
            <dt>{label}</dt>
            <dd>
                <span>{call.weekdayLong}</span>
                <b>{call.time}</b>
            </dd>
        </div>
    );
}

/**
 * Every review team and when it meets: the six teams by rating, lowest first, each with its
 * rating range, its colour, its namesake and the day and time of its peer review and its sensei
 * review. Nothing here is a button: staff place members on teams. Under a mouse, the pointer on
 * a team lights that team's two calls in the week below (`onLight`).
 */
export function TeamTimes({
    week,
    lit,
    onLight,
}: {
    week: Week;
    lit: TeamName | null;
    onLight: (team: TeamName | null) => void;
}) {
    const ref = useReveal<HTMLDivElement>();
    return (
        <div ref={ref} className={c.teams}>
            {/* Column titles for the eye. Each call names its own kind for a screen reader. */}
            <div className={c.teamsHead} data-chunk='fade' aria-hidden>
                <span>{CALENDAR.labels.peerReview}</span>
                <span>{CALENDAR.labels.senseiReview}</span>
            </div>
            <ul className={c.teamList} aria-label={TEAMS.headline}>
                {week.teams.map((team) => (
                    <li
                        key={team.name}
                        className={c.team}
                        style={teamAccent(team.name)}
                        data-chunk
                        data-lit={lit === team.name}
                        onPointerEnter={(event) =>
                            event.pointerType === 'mouse' && onLight(team.name)
                        }
                        onPointerLeave={() => onLight(null)}
                    >
                        <Portrait team={team.name} />
                        <p className={c.teamName}>
                            <i className={s.dot} aria-hidden />
                            Team {team.name}
                        </p>
                        <p className={c.band}>{team.band}</p>
                        <dl className={c.calls}>
                            <Call
                                label={CALENDAR.labels.peerReview}
                                call={team.peerReview}
                                column={1}
                            />
                            <Call
                                label={CALENDAR.labels.senseiReview}
                                call={team.senseiReview}
                                column={2}
                            />
                        </dl>
                    </li>
                ))}
            </ul>
        </div>
    );
}
