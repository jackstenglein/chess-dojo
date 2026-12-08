'use client';

/**
 * The YouTube embed of the sample review: privacy-enhanced (youtube-nocookie.com), driven
 * over postMessage so no third-party script loads on the page. The player reports its
 * position, which moves the chapter list's progress line, and takes seek commands. If the
 * player never answers, a chapter still works: the embed reloads at that chapter.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { SAMPLE_REVIEW } from '../../content/sampleReview';

const PLAYER_ORIGIN = 'https://www.youtube-nocookie.com';
/** How often, and how many times, the page asks a loaded player to start reporting. */
const HELLO_EVERY_MS = 500;
const HELLO_TRIES = 40;

/** "0:21" or "1:02:03" to seconds. */
export function toSeconds(at: string): number {
    return at.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

function embedUrl(start: number) {
    const params = new URLSearchParams({
        autoplay: '1',
        rel: '0',
        playsinline: '1',
        enablejsapi: '1',
        origin: window.location.origin,
    });
    if (start > 0) {
        params.set('start', String(start));
    }
    return `${PLAYER_ORIGIN}/embed/${SAMPLE_REVIEW.youtubeId}?${params.toString()}`;
}

/** The playback position in a message from the player, if it carries one. */
function positionIn(data: unknown): number | undefined {
    try {
        const message = (typeof data === 'string' ? JSON.parse(data) : data) as {
            info?: { currentTime?: unknown };
        } | null;
        const time = message?.info?.currentTime;
        return typeof time === 'number' ? time : undefined;
    } catch {
        return undefined;
    }
}

/**
 * `playing` is true while the iframe is on the page; `start` is where the visitor asked the
 * video to begin. Spread `frame` on the iframe. `time` is the position in whole seconds,
 * `undefined` until the video is on the page.
 */
export function useSamplePlayer(playing: boolean, start: number) {
    const frameRef = useRef<HTMLIFrameElement>(null);
    const answered = useRef(false);
    const hello = useRef(0);
    /** Set when a chapter had to reload the embed because the player was not answering. */
    const [reloadAt, setReloadAt] = useState<number>();
    const [reported, setReported] = useState<number>();

    const send = useCallback((message: object) => {
        frameRef.current?.contentWindow?.postMessage(JSON.stringify(message), PLAYER_ORIGIN);
    }, []);

    useEffect(() => {
        if (!playing) {
            return;
        }
        const onMessage = (event: MessageEvent) => {
            if (event.origin !== PLAYER_ORIGIN) {
                return;
            }
            answered.current = true;
            const position = positionIn(event.data);
            if (position !== undefined) {
                setReported(Math.floor(position));
            }
        };
        window.addEventListener('message', onMessage);
        return () => {
            window.removeEventListener('message', onMessage);
            window.clearInterval(hello.current);
        };
    }, [playing]);

    /** Once the embed has loaded, ask it to report, until it answers. */
    const onLoad = useCallback(() => {
        window.clearInterval(hello.current);
        answered.current = false;
        let tries = 0;
        const greet = () => {
            if (answered.current || tries++ >= HELLO_TRIES) {
                window.clearInterval(hello.current);
                return;
            }
            send({ event: 'listening', id: 'sample-review', channel: 'widget' });
        };
        greet();
        hello.current = window.setInterval(greet, HELLO_EVERY_MS);
    }, [send]);

    const seek = useCallback(
        (at: number) => {
            setReported(at);
            if (answered.current && frameRef.current?.contentWindow) {
                send({ event: 'command', func: 'seekTo', args: [at, true] });
                send({ event: 'command', func: 'playVideo', args: [] });
            } else {
                setReloadAt(at);
            }
        },
        [send],
    );

    const firstStart = reloadAt ?? start;
    return {
        frame: playing ? { ref: frameRef, src: embedUrl(firstStart), onLoad } : undefined,
        time: playing ? (reported ?? firstStart) : undefined,
        seek,
    };
}
