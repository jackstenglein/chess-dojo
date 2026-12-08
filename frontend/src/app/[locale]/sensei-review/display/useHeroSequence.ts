'use client';

import { useEffect, useRef, useState } from 'react';
import { HERO_PACE } from '../motion';
import {
    CAPTION_LINES,
    CLIP_LENGTH,
    FINAL_CAPTION,
    MISTAKE_AT,
    PLY_BEFORE_MISTAKE,
    PLY_MISTAKE,
} from './game';

export interface CallState {
    /**
     * @deprecated The screen turns on in CSS now and nothing reads this. It stays only so the
     * sample review's still, which sets it, needs no edit. Ticket 11 can drop both.
     */
    power?: boolean;
    /** Jesse's clip is playing. Until then the call shows its poster frame. */
    call: boolean;
    ply: number;
    /** The arrow and the "??" on 19...Bg5 are drawn. */
    mark: boolean;
    /** How many of the three hero lines are showing. */
    lines: number;
    caption: string;
}

/** The poster frame: the call as it is before anything plays. */
const POSTER: CallState = { call: false, ply: 0, mark: false, lines: 0, caption: '' };

/** The finished hero: what reduced motion shows at once, and where the sequence ends. */
export const CALL_END: CallState = {
    call: true,
    ply: PLY_MISTAKE,
    mark: true,
    lines: 3,
    caption: FINAL_CAPTION,
};

/** The caption line Jesse is on at this clip time. */
export function captionAt(time: number) {
    let text = '';
    for (const line of CAPTION_LINES) {
        if (time >= line.at) {
            text = line.text;
        }
    }
    return text;
}

/**
 * The pace is HERO_PACE's (motion.ts). On the first pass the clip starts early enough that the
 * moves are all played before Jesse reaches "And then here".
 */
const FIRST_START = HERO_PACE.clipStart;
/** The display arrives and its screen turns on (CSS) before anything on it plays. */
const T_SETTLE = HERO_PACE.settle;
/** How long the sequence waits for the clip. After that it plays over the poster. */
const CLIP_WAIT = 2600;
/** The first move, in milliseconds after the clip starts. */
const T_MOVES = HERO_PACE.firstMove;
const MOVE_STEP = HERO_PACE.move;
/** The three lines, in milliseconds after the mistake is marked. */
const T_LINES = HERO_PACE.lines;

/**
 * The hero sequence, one thing at a time. The call waits on its poster frame until Jesse's
 * clip can play. Then the clip starts, the moves play to 19.Nh5, Jesse reaches "And then
 * here" and 19...Bg5?? is marked, and the three lines appear in order. After that the board
 * keeps the mistake while the clip and its captions loop. With reduced motion it is the
 * finished state from the start.
 *
 * `start` is usually "the display is in view". Put `videoRef` on Jesse's clip.
 */
export function useHeroSequence(start: boolean, reduced: boolean | undefined) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [state, setState] = useState<CallState>(POSTER);

    useEffect(() => {
        if (!start || reduced !== false) {
            return;
        }

        const video = videoRef.current;
        const timers: number[] = [];
        let frame = 0;
        let clockStart = 0;
        let begun = false;
        let movesDone = false;
        let mistakeShown = false;
        const at = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));
        const patch = (next: Partial<CallState>) => setState((old) => ({ ...old, ...next }));

        const tick = () => {
            const playing = video && !video.paused && video.readyState >= 2;
            const time = playing
                ? video.currentTime
                : ((performance.now() - clockStart) / 1000) % CLIP_LENGTH;
            const caption = captionAt(time);

            if (movesDone && !mistakeShown && time >= MISTAKE_AT) {
                mistakeShown = true;
                T_LINES.forEach((ms, index) => at(ms, () => patch({ lines: index + 1 })));
            }
            setState((old) => {
                const ply = mistakeShown ? PLY_MISTAKE : old.ply;
                if (old.caption === caption && old.ply === ply && old.mark === mistakeShown) {
                    return old;
                }
                return { ...old, caption, ply, mark: mistakeShown };
            });
            frame = requestAnimationFrame(tick);
        };

        /** The clip plays (or was given up on): the call goes live and the moves start. */
        const begin = () => {
            if (begun) {
                return;
            }
            begun = true;
            patch({ call: true });
            clockStart = performance.now() - FIRST_START * 1000;
            frame = requestAnimationFrame(tick);
            for (let ply = 1; ply <= PLY_BEFORE_MISTAKE; ply++) {
                at(T_MOVES + ply * MOVE_STEP, () => {
                    patch({ ply });
                    if (ply === PLY_BEFORE_MISTAKE) {
                        movesDone = true;
                    }
                });
            }
        };

        const seek = () => {
            try {
                if (video) {
                    video.currentTime = FIRST_START;
                }
            } catch {
                // The clip is not seekable yet; it starts from zero.
            }
        };
        if (video) {
            // The clip loads from here on. Its poster covers the wait.
            video.preload = 'auto';
            video.addEventListener('playing', begin);
            if (video.readyState >= 1) {
                seek();
            } else {
                video.addEventListener('loadedmetadata', seek);
            }
        }
        at(T_SETTLE, () => {
            if (video) {
                void video.play().catch(() => undefined);
            }
        });
        at(T_SETTLE + CLIP_WAIT, begin);

        return () => {
            timers.forEach((timer) => window.clearTimeout(timer));
            cancelAnimationFrame(frame);
            video?.removeEventListener('playing', begin);
            video?.removeEventListener('loadedmetadata', seek);
        };
    }, [start, reduced]);

    return { state: reduced ? CALL_END : state, videoRef };
}
