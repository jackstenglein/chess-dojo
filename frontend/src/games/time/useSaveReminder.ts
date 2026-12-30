import { useAuth } from '@/auth/Auth';
import { useRepertoireSpyPlay } from '@/board/pgn/explorer/player/RepertoireSpyPlayContext';
import { useChess } from '@/board/pgn/PgnBoard';
import { TimerContext } from '@/components/timer/TimerContext';
import { use, useEffect, useRef, useState } from 'react';
import { CarriedTime, setUnsavedTime } from './annotationTimeStore';
import { useActiveTime } from './useActiveTime';
import { observeAnnotations } from './useAnnotationTime';

/** How long the user works on an unsaved game before they are reminded to save it. */
const REMINDER_MS = 60_000;

/**
 * Tracks the time spent on an unsaved game, so that it counts once the game is saved, and
 * returns whether to remind the user to save it.
 */
export function useSaveReminder() {
    const { user } = useAuth();
    const { chess } = useChess();
    const timer = use(TimerContext);
    const isPlaying = useRepertoireSpyPlay().isPlaying;
    const [reminder, setReminder] = useState<'waiting' | 'open' | 'closed'>('waiting');
    const total = useRef(0);
    const time = useRef<CarriedTime>({ ms: 0, edited: false });

    useEffect(() => {
        const current = time.current;
        setUnsavedTime(current);
        return () => setUnsavedTime(undefined);
    }, []);

    useEffect(() => {
        if (chess) {
            return observeAnnotations(chess, () => {
                time.current.edited = true;
            });
        }
    }, [chess]);

    useActiveTime(Boolean(user) && !isPlaying, (ms) => {
        total.current += ms;
        if (!timer?.isRunning) {
            time.current.ms += ms;
        }
        if (total.current >= REMINDER_MS && chess?.plyCount()) {
            setReminder((value) => (value === 'waiting' ? 'open' : value));
        }
    });

    return { showReminder: reminder === 'open', closeReminder: () => setReminder('closed') };
}
