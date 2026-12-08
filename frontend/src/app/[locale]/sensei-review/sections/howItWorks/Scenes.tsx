'use client';

/**
 * The five How it works scenes: small pieces of product UI, one per step. Each is drawn at a
 * fixed design size and scaled by <Fit>. Everything in them is example data from
 * content/howItWorks.ts, under an "Example" chip; none of it is a member's data.
 */
import { ChessDojoIcon } from '@/style/ChessDojoIcon';
import { CSSProperties, ReactNode } from 'react';
import { SCENES as DATA } from '../../content/howItWorks';
import { EXAMPLE_LABEL, REVIEW_TEAMS } from '../../content/shared';
import { GameBoard, StillBoard } from '../../display/Board';
import { Fit, Window } from '../../display/Display';
import { CLIP, PLY_MISTAKE } from '../../display/game';
import { IconCheck, IconPeople, IconPlay } from '../../display/icons';
import { useInView, useMedia } from '../../motion';
import s from './scenes.module.css';

/** Every scene is drawn at this size. Same 16:10 as the display. */
export const SCENE_W = 720;
export const SCENE_H = 450;
/** On phones the scenes are laid out again at this size, so their text stays readable. */
export const SCENE_COMPACT_W = 400;
export const SCENE_COMPACT_H = 480;
const COMPACT_QUERY = '(max-width: 599px)';

export interface SceneProps {
    /** Plays the scene's short entrance. */
    on: boolean;
    compact?: boolean;
}

function Scene({
    name,
    title,
    on,
    compact,
    children,
}: SceneProps & { name: string; title: string; children: ReactNode }) {
    return (
        <div
            className={s.scene}
            role='img'
            aria-label={`${EXAMPLE_LABEL}: ${title}`}
            data-scene={name}
            data-on={on}
            data-compact={!!compact}
        >
            <div className={s.sceneBar}>
                <ChessDojoIcon sx={{ fontSize: 22 }} />
                <span>{title}</span>
                <em>{EXAMPLE_LABEL}</em>
            </div>
            <div className={s.sceneBody}>{children}</div>
        </div>
    );
}

const order = (index: number) => ({ '--i': index }) as CSSProperties;

/** The rating line runs a little past the last band's start, so 2000+ has a width. */
const SCALE_MAX = 2300;
const percent = (rating: number) => `${(rating / SCALE_MAX) * 100}%`;

/** 1. Review teams: a rating lands on the team for its band. */
function TeamScene(props: SceneProps) {
    const { title, ratingLabel, rating, team: yours, note } = DATA.team;
    return (
        <Scene name='team' title={title} {...props}>
            <div className={s.teamTop}>
                <span>{ratingLabel}</span>
                <b>{rating}</b>
            </div>
            <div className={s.teamRows}>
                {REVIEW_TEAMS.map((team) => (
                    <div key={team.name} className={s.teamRow} data-yours={team.name === yours}>
                        <span className={s.teamName}>{team.name}</span>
                        <span className={s.teamBand}>{team.band}</span>
                        <span className={s.teamTrack}>
                            <i
                                style={{
                                    left: percent(team.from),
                                    width: percent((team.to ?? SCALE_MAX) - team.from),
                                }}
                            />
                        </span>
                    </div>
                ))}
                <span className={s.teamMarkerLane}>
                    <i style={{ left: percent(rating) }} />
                </span>
            </div>
            <div className={s.teamNote}>
                <IconPeople />
                {note}
            </div>
        </Scene>
    );
}

/** 2. Sparring and the training plan, between calls. */
function TrainScene(props: SceneProps) {
    const { title, tasksTitle, tasks, progress, sparTitle, sparNote, sparFen } = DATA.train;
    return (
        <Scene name='train' title={title} {...props}>
            <div className={s.trainTasks}>
                <div className={s.blockTitle}>{tasksTitle}</div>
                {tasks.map((task, index) => (
                    <div
                        key={task.name}
                        className={s.task}
                        data-done={task.done}
                        style={order(index)}
                    >
                        <i>
                            <IconCheck />
                        </i>
                        <span>{task.name}</span>
                        <em>{task.tag}</em>
                    </div>
                ))}
                <div className={s.trainBar}>
                    <span>
                        <i />
                    </span>
                    {progress}
                </div>
            </div>
            <div className={s.sparCard}>
                <div className={s.blockTitle}>{sparTitle}</div>
                <div className={s.sparBoard}>
                    <StillBoard fen={sparFen} />
                </div>
                <div className={s.sparMeta}>{sparNote}</div>
            </div>
        </Scene>
    );
}

/** 3. Two review calls a week: the peer review, and the sensei review a few days later. */
function CallsScene(props: SceneProps) {
    const { title, days, peer, sensei, gap } = DATA.calls;
    return (
        <Scene name='calls' title={title} {...props}>
            <div className={s.week}>
                {days.map((day, index) => (
                    <div
                        key={day}
                        className={s.weekDay}
                        data-call={
                            index === peer.day
                                ? 'peer'
                                : index === sensei.day
                                  ? 'sensei'
                                  : undefined
                        }
                        style={{ gridColumn: index + 1 }}
                    >
                        <span>{day}</span>
                        <i />
                    </div>
                ))}
                <div
                    className={s.weekGap}
                    style={{ gridColumn: `${peer.day + 2} / ${sensei.day + 1}` }}
                >
                    <i />
                    <span>{gap}</span>
                </div>
            </div>
            <div className={s.callRows}>
                {[peer, sensei].map((call, index) => (
                    <div
                        key={call.name}
                        className={s.callRow}
                        data-call={index === 0 ? 'peer' : 'sensei'}
                        style={order(index)}
                    >
                        <span>{call.when}</span>
                        <b>{call.name}</b>
                        <em>{call.note}</em>
                    </div>
                ))}
            </div>
        </Scene>
    );
}

/** 4. Your turn: your games and your Dojo profile go on the table. */
function TurnScene(props: SceneProps) {
    const { title, flag, gamesTitle, games, profileTitle, profile } = DATA.turn;
    return (
        <Scene name='turn' title={title} {...props}>
            <div className={s.turnFlag}>{flag}</div>
            <div className={s.turnGames}>
                <div className={s.blockTitle}>{gamesTitle}</div>
                {games.map((game, index) => (
                    <div key={game.opening} className={s.gameRow} style={order(index)}>
                        <i>
                            <IconCheck />
                        </i>
                        <span>{game.opening}</span>
                        <em>{game.control}</em>
                        <b>{game.result}</b>
                    </div>
                ))}
            </div>
            <div className={s.turnProfile}>
                <div className={s.blockTitle}>{profileTitle}</div>
                <div className={s.profileGrid}>
                    {profile.map((item, index) => (
                        <div key={item.label} className={s.profileItem} style={order(index)}>
                            <b>{item.value}</b>
                            <span>{item.label}</span>
                        </div>
                    ))}
                </div>
            </div>
        </Scene>
    );
}

/** 5. Recordings: one recording open, and every team's calls listed beside it. */
function RecordingsScene(props: SceneProps) {
    const { title, nowTitle, nowBy, listTitle } = DATA.recordings;
    return (
        <Scene name='recordings' title={title} {...props}>
            <div className={s.recPlayer}>
                <div className={s.recScreen}>
                    <div className={s.recBoard}>
                        <GameBoard ply={PLY_MISTAKE} mark />
                    </div>
                    <div className={s.recCam}>
                        {/* A 24 KB still on the static path; the scene is one labelled image. */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={CLIP.poster} alt='' loading='lazy' decoding='async' />
                    </div>
                </div>
                <div className={s.recScrub}>
                    <IconPlay />
                    <span>
                        <i />
                    </span>
                </div>
                <div className={s.recNow}>
                    <b>{nowTitle}</b>
                    <span>{nowBy}</span>
                </div>
            </div>
            <div className={s.recList}>
                <div className={s.blockTitle}>{listTitle}</div>
                {REVIEW_TEAMS.map((team, index) => (
                    <div key={team.name} className={s.recRow} style={order(index)}>
                        <b>{team.name}</b>
                        <span>{team.band}</span>
                    </div>
                ))}
            </div>
        </Scene>
    );
}

/** In step order: team, train, calls, turn, recordings. */
export const SCENES = [TeamScene, TrainScene, CallsScene, TurnScene, RecordingsScene];

/**
 * One scene in a plain window, for the stacked layout. It plays once when it scrolls into
 * view; pass `still` to show it finished from the start.
 */
export function StepScene({
    index,
    still = false,
    className,
}: {
    index: number;
    still?: boolean;
    className?: string;
}) {
    const [ref, inView] = useInView<HTMLDivElement>({ threshold: 0.5 });
    const compact = useMedia(COMPACT_QUERY) ?? false;
    const Scene = SCENES[index];
    return (
        <div ref={ref} className={className}>
            <Window>
                <Fit
                    width={compact ? SCENE_COMPACT_W : SCENE_W}
                    height={compact ? SCENE_COMPACT_H : SCENE_H}
                >
                    <Scene on={still || inView} compact={compact} />
                </Fit>
            </Window>
        </div>
    );
}
