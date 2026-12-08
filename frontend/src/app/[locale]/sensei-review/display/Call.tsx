'use client';

import { ChessDojoIcon } from '@/style/ChessDojoIcon';
import { RefObject } from 'react';
import { DISPLAY } from '../content/hero';
import { GameBoard } from './Board';
import s from './display.module.css';
import { CLIP, CLOCKS, MOVES, PLY_MISTAKE } from './game';
import {
    IconCamera,
    IconCaptions,
    IconChat,
    IconHand,
    IconLeave,
    IconMic,
    IconMore,
    IconPeople,
    IconShare,
} from './icons';
import { CallState } from './useHeroSequence';

function ClockGraph({ ply }: { ply: number }) {
    const width = 288;
    const height = 92;
    const maxMoves = CLOCKS.white.length - 1;
    const top = 46 * 60;
    const point = (move: number, seconds: number) =>
        `${((move / maxMoves) * width).toFixed(1)},${(height - (Math.max(0, seconds) / top) * height).toFixed(1)}`;
    const line = (clocks: number[]) =>
        clocks.map((seconds, move) => point(move, seconds)).join(' ');
    const blackMove = Math.min(CLOCKS.black.length - 1, Math.floor(ply / 2));
    const [dotX, dotY] = point(blackMove, CLOCKS.black[blackMove]).split(',');

    return (
        <div className={s.clock}>
            <div className={s.panelTitle}>{DISPLAY.clockTitle}</div>
            <svg viewBox={`-2 -4 ${width + 4} ${height + 8}`}>
                <line x1={0} y1={height} x2={width} y2={height} className={s.clockAxis} />
                <line x1={0} y1={0} x2={0} y2={height} className={s.clockAxis} />
                <polyline points={line(CLOCKS.white)} className={s.clockWhite} />
                <polyline points={line(CLOCKS.black)} className={s.clockBlack} />
                {ply >= 2 && <circle cx={dotX} cy={dotY} r={4} className={s.clockDot} />}
            </svg>
            <div className={s.clockLegend}>
                <span data-side='white'>{DISPLAY.clockWhite}</span>
                <span data-side='black'>{DISPLAY.clockBlack}</span>
                <span className={s.clockScale}>{DISPLAY.clockControl}</span>
            </div>
        </div>
    );
}

/** The move list shows the game up to the mistake: 19 rows, of which this many fit the panel. */
const MOVE_ROWS = PLY_MISTAKE / 2;
const MOVE_ROW_HEIGHT = 26;
const MOVES_VIEW_HEIGHT = 334;

/**
 * Moves only, plus "??" on Bg5 once it is marked. No names, ratings or notes. Every row has
 * its place from the start and the list is moved with a transform, so a new move never
 * shifts the layout.
 */
function MoveList({ ply, mark }: { ply: number; mark: boolean }) {
    const cell = (movePly: number) => {
        if (movePly > ply) {
            return <span className={s.moveCell} />;
        }
        const isMistake = movePly === PLY_MISTAKE && mark;
        return (
            <span className={s.moveCell} data-current={movePly === ply} data-mistake={isMistake}>
                {MOVES[movePly - 1].san + (isMistake ? '??' : '')}
            </span>
        );
    };
    const played = Math.ceil(ply / 2);
    const scrolled = Math.max(0, played * MOVE_ROW_HEIGHT - MOVES_VIEW_HEIGHT);
    return (
        <div className={s.moves}>
            <div style={{ transform: `translateY(${-scrolled}px)` }}>
                {Array.from({ length: MOVE_ROWS }, (_, row) => (
                    <div key={row} className={s.moveRow}>
                        <span className={s.moveNumber}>{row < played ? row + 1 : ''}</span>
                        {cell(row * 2 + 1)}
                        {cell(row * 2 + 2)}
                    </div>
                ))}
            </div>
        </div>
    );
}

/** The shared screen: the ChessDojo game page, rebuilt. */
function GamePage({ ply, mark }: { ply: number; mark: boolean }) {
    return (
        <div className={s.gamePage}>
            <div className={s.appBar}>
                <ChessDojoIcon sx={{ fontSize: 22 }} />
                {DISPLAY.appBar.map((item) => (
                    <span key={item} data-active={item === DISPLAY.appBarActive || undefined}>
                        {item}
                    </span>
                ))}
            </div>
            <div className={s.gameBoard}>
                <GameBoard ply={ply} mark={mark} />
            </div>
            <div className={s.gameSide}>
                <MoveList ply={ply} mark={mark} />
                <ClockGraph ply={ply} />
            </div>
        </div>
    );
}

/**
 * Jesse's clip: muted, looping, loaded and started by the hero sequence. Until it plays the
 * tile shows the poster. A still when not `live`.
 */
export function JesseVideo({
    videoRef,
    live,
}: {
    videoRef?: RefObject<HTMLVideoElement | null>;
    live: boolean;
}) {
    if (!live) {
        // The poster is a 24 KB JPEG on the static path, so next/image adds nothing here.
        // eslint-disable-next-line @next/next/no-img-element
        return <img src={CLIP.poster} alt='' decoding='async' />;
    }
    return (
        <video ref={videoRef} muted loop playsInline preload='none' poster={CLIP.poster}>
            <source src={CLIP.webm} type='video/webm' />
            <source src={CLIP.mp4} type='video/mp4' />
        </video>
    );
}

/**
 * The call, at a fixed 1280 x 800 design size (scale it with <Fit>). Laid out like a video
 * call with a shared screen: main stage, one camera tile, captions, a control bar. Everything
 * but the caption is hidden from screen readers; the display's label describes the picture.
 */
export function CallScreen({
    state,
    videoRef,
    live = true,
}: {
    state: CallState;
    videoRef?: RefObject<HTMLVideoElement | null>;
    live?: boolean;
}) {
    return (
        <div className={s.call} data-on={state.call}>
            <div className={s.browserBar} aria-hidden>
                <span className={s.browserDots}>
                    <i />
                    <i />
                    <i />
                </span>
                <span className={s.browserTab}>
                    <i className={s.recDot} />
                    {DISPLAY.tab}
                </span>
            </div>
            <div className={s.stage} aria-hidden>
                <GamePage ply={state.ply} mark={state.mark} />
            </div>
            <div className={s.side} aria-hidden>
                <div className={s.tile}>
                    <JesseVideo videoRef={videoRef} live={live} />
                    <span className={s.tileName}>{DISPLAY.sensei}</span>
                    <span className={s.speaking}>
                        <i />
                        <i />
                        <i />
                    </span>
                </div>
                <div className={s.people}>
                    <IconPeople />
                    <span>{DISPLAY.chip}</span>
                </div>
            </div>
            <div className={s.captions} data-on={state.caption !== ''}>
                <span className={s.captionName}>{DISPLAY.captionSpeaker}</span>
                <p>{state.caption}</p>
            </div>
            <div className={s.controls} aria-hidden>
                <span className={s.controlsLeft}>
                    <i className={s.recDot} />
                    {DISPLAY.recording}
                </span>
                <span className={s.controlsMid}>
                    <i>
                        <IconMic />
                    </i>
                    <i>
                        <IconCamera />
                    </i>
                    <i data-active>
                        <IconCaptions />
                    </i>
                    <i>
                        <IconHand />
                    </i>
                    <i>
                        <IconShare />
                    </i>
                    <i>
                        <IconMore />
                    </i>
                    <i data-leave>
                        <IconLeave />
                    </i>
                </span>
                <span className={s.controlsRight}>
                    <i>
                        <IconPeople />
                    </i>
                    <i>
                        <IconChat />
                    </i>
                </span>
            </div>
        </div>
    );
}

/**
 * Phones: a crop of the call. A header strip, the board, then Jesse's tile with the caption.
 * No monitor and no call chrome.
 */
export function CallCrop({
    state,
    videoRef,
    live = true,
    label,
}: {
    state: CallState;
    videoRef: RefObject<HTMLVideoElement | null>;
    live?: boolean;
    label: string;
}) {
    return (
        <figure className={s.crop}>
            <figcaption className={s.srOnly}>{label}</figcaption>
            <div className={s.cropCall} aria-hidden>
                <div className={s.cropBar}>
                    <span>
                        <i className={s.recDot} />
                        {DISPLAY.tab}
                    </span>
                    <span>
                        <IconPeople />
                        {DISPLAY.chip}
                    </span>
                </div>
                <div className={s.cropBoard}>
                    <GameBoard ply={state.ply} mark={state.mark} />
                </div>
            </div>
            <div className={s.cropRow}>
                <div className={s.cropTile} aria-hidden>
                    <JesseVideo videoRef={videoRef} live={live} />
                </div>
                <div className={s.cropCaption}>
                    <span className={s.cropMeta}>{DISPLAY.sensei}</span>
                    <p data-on={state.caption !== ''}>{state.caption || ' '}</p>
                </div>
            </div>
        </figure>
    );
}
