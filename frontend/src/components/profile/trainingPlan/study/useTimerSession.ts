import { clear, clockFrom, isExpired, pause, start } from '@/components/timer/clock';
import { TimerControlsContext } from '@/components/timer/TimerContext';
import { User } from '@/database/user';
import { use, useCallback, useEffect, useRef, useState } from 'react';
import {
    deduct,
    finish,
    foreignClock,
    harvest,
    HIDDEN_GRACE_MS,
    Session,
    sessionFor,
} from './timerSession';

const isNobody = (session: Session | undefined) =>
    session?.kind === 'attached' && session.pausedBy === 'nobody';

type Timeout = ReturnType<typeof setTimeout>;

// The latest claim wins. Tab IDs break ties when tabs restore at the same time.
const CHANNEL = 'dojo-reader-timer';
interface HandOff {
    taskId: string;
    tabId: string;
    at: number;
}
const announcedBefore = (other: HandOff, own: HandOff | undefined) =>
    !!own && (other.at < own.at || (other.at === own.at && other.tabId < own.tabId));
const HANDED_OFF: Session = { kind: 'handed-off' };
const newTabId = () => Math.random().toString(36).slice(2);

/**
 * Start or resume the timer when the task opens. Only move it from another task on request.
 * Pause on exit or after a grace period in a hidden tab. Check the server before resuming.
 * Only the member can resume a manual pause during a session. Done pauses until the next game.
 */
export function useTimerSession(
    readerTaskId: string | undefined,
    enabled: boolean,
): {
    session: Session | undefined;
    /** Returns whole minutes from the supplied user record or the current clock. */
    peek: (fresh?: User) => number;
    /**
     * Deduct posted minutes from the current clock. With `stop`, pause the remaining
     * seconds until `reopen`. Wait for any clock write before resolving.
     */
    commit: (minutes: number, opts: { stop: boolean }) => Promise<void>;
    /** Resumes from the remaining seconds only if Done paused the clock. */
    reopen: () => Promise<void>;
    /** Returns the other task and its whole minutes, if any. */
    foreign: (fresh?: User) => { taskId: string; minutes: number } | undefined;
    /**
     * Claims the session and starts this task at zero in one write. Skips the switch if the clock
     * has moved away from `fromTaskId`.
     */
    switchHere: (fromTaskId: string) => Promise<void>;
    /** Checks the server for changes before reclaiming the session from another tab. */
    takeOver: () => Promise<void>;
} {
    const taskId = enabled ? readerTaskId : undefined;
    const { clock, isRunning, setClock, getClock, reconcile } = use(TimerControlsContext);
    const sessionRef = useRef<Session | undefined>(undefined);
    // A handoff applies only to the current visit. Changing tasks clears it.
    const [visit, setVisit] = useState({ taskId, handedOff: false });
    if (visit.taskId !== taskId) {
        setVisit({ taskId, handedOff: false });
    }
    const handedOff = !!taskId && visit.taskId === taskId && visit.handedOff;
    const readSession = useCallback(() => {
        if (!readerTaskId) return undefined;
        return handedOff
            ? HANDED_OFF
            : sessionFor(clock, readerTaskId, isRunning, sessionRef.current);
    }, [readerTaskId, handedOff, clock, isRunning]);
    const session = readSession();

    // Done can precede the clock update. Keep the pause reason until the clock or visit changes.
    useEffect(() => {
        sessionRef.current = readSession();
    }, [readSession]);

    const [tabId] = useState(newTabId);
    const channel = useRef<BroadcastChannel | undefined>(undefined);
    const lastAnnounce = useRef<HandOff | undefined>(undefined);
    // Timestamp each takeover after the latest claim sent or received to avoid ties.
    const newestAt = useRef(0);
    useEffect(() => {
        if (!taskId || typeof BroadcastChannel === 'undefined') {
            return;
        }
        const opened = new BroadcastChannel(CHANNEL);
        opened.onmessage = ({ data }: MessageEvent<Partial<HandOff> | undefined>) => {
            if (data?.taskId !== taskId || data.tabId === tabId || typeof data.at !== 'number') {
                return;
            }
            newestAt.current = Math.max(newestAt.current, data.at);
            if (announcedBefore(data as HandOff, lastAnnounce.current)) {
                return;
            }
            // Record the handoff now so pagehide cannot pause the clock before the next render.
            sessionRef.current = HANDED_OFF;
            setVisit({ taskId, handedOff: true });
        };
        channel.current = opened;
        return () => {
            opened.close();
            channel.current = undefined;
        };
    }, [taskId, tabId]);
    const announce = useCallback(
        (taskId: string) => {
            const at = Math.max(Date.now(), newestAt.current + 1);
            const message: HandOff = { taskId, tabId, at };
            lastAnnounce.current = message;
            newestAt.current = at;
            channel.current?.postMessage(message);
        },
        [tabId],
    );

    // A takeover clears openedFor so this tab can reopen the session.
    const openedFor = useRef<string | undefined>(undefined);
    useEffect(() => {
        if (!taskId) {
            openedFor.current = undefined;
            return;
        }
        if (openedFor.current === taskId) {
            return;
        }
        openedFor.current = taskId;
        announce(taskId);
        const current = sessionRef.current;
        const taskless = clock.kind !== 'idle' && !clock.taskId;
        if (current?.kind === 'attached' && (current.pausedBy !== 'nobody' || taskless)) {
            void setClock(start(clock, taskId, Date.now()));
        }
    }, [taskId, clock, setClock, announce, handedOff]);

    const grace = useRef<Timeout | undefined>(undefined);
    const cancelGrace = useCallback(() => {
        clearTimeout(grace.current);
        grace.current = undefined;
    }, []);
    const pauseAsReader = useCallback(() => {
        sessionRef.current = { kind: 'attached', pausedBy: 'reader' };
        return setClock(pause(getClock(), Date.now()));
    }, [setClock, getClock]);
    const armGrace = useCallback(() => {
        if (grace.current !== undefined) {
            return;
        }
        grace.current = setTimeout(() => {
            grace.current = undefined;
            if (document.visibilityState === 'hidden' && isNobody(sessionRef.current)) {
                void pauseAsReader();
            }
        }, HIDDEN_GRACE_MS);
    }, [pauseAsReader]);

    // Check visibility on load. The tab may already be hidden when the book opens.
    const nobody = isNobody(session);
    useEffect(() => {
        if (!taskId) {
            return;
        }
        if (!nobody) {
            cancelGrace();
        } else if (document.visibilityState === 'hidden') {
            armGrace();
        }
    }, [nobody, taskId, armGrace, cancelGrace]);

    const pendingLeave = useRef<{ taskId: string; timer: Timeout } | undefined>(undefined);
    // Ignore queued switches and restarts after this tab leaves the task or the page.
    const alive = useRef<string | undefined>(undefined);
    useEffect(() => {
        if (!taskId) {
            return;
        }
        if (pendingLeave.current?.taskId === taskId) {
            clearTimeout(pendingLeave.current.timer);
            pendingLeave.current = undefined;
        }
        alive.current = taskId;
        let cancelled = false;
        // Another device may have changed the clock while this tab was hidden.
        const resume = async () => {
            const fresh = await reconcile();
            if (!fresh || cancelled) {
                return;
            }
            const running = fresh.kind === 'running' && !isExpired(fresh, Date.now());
            const next = sessionFor(fresh, taskId, running, sessionRef.current);
            // Resume only a Reader pause. Done may have paused the clock during the fetch.
            if (next.kind === 'attached' && next.pausedBy === 'reader') {
                void setClock(start(fresh, taskId, Date.now()));
            }
        };
        const onVisibility = () => {
            if (document.visibilityState === 'hidden') {
                cancelled = true;
                if (isNobody(sessionRef.current)) {
                    armGrace();
                }
                return;
            }
            cancelGrace();
            alive.current = taskId;
            if (
                sessionRef.current?.kind === 'attached' &&
                sessionRef.current.pausedBy === 'reader'
            ) {
                cancelled = false;
                void resume();
            }
        };
        // A page load can skip React cleanup. Handle pagehide and pageshow for history restores.
        const onPageHide = () => {
            cancelGrace();
            alive.current = undefined;
            if (isNobody(sessionRef.current)) {
                void pauseAsReader();
            }
        };
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('pageshow', onVisibility);
        window.addEventListener('pagehide', onPageHide);
        return () => {
            alive.current = undefined;
            cancelled = true;
            cancelGrace();
            document.removeEventListener('visibilitychange', onVisibility);
            window.removeEventListener('pageshow', onVisibility);
            window.removeEventListener('pagehide', onPageHide);
            if (!isNobody(sessionRef.current)) {
                return;
            }
            // Delay the pause by one tick so a Strict Mode remount of the same task can cancel it.
            pendingLeave.current = {
                taskId,
                timer: setTimeout(() => void setClock(pause(getClock(), Date.now())), 0),
            };
        };
    }, [taskId, setClock, getClock, reconcile, armGrace, cancelGrace, pauseAsReader]);

    const currentClock = useCallback(
        (fresh?: User) => (fresh ? clockFrom(fresh, getClock()) : getClock()),
        [getClock],
    );
    const peek = useCallback(
        (fresh?: User) =>
            taskId ? (harvest(currentClock(fresh), taskId, Date.now())?.minutes ?? 0) : 0,
        [taskId, currentClock],
    );
    const commit = useCallback(
        (minutes: number, { stop }: { stop: boolean }) => {
            if (!taskId) {
                return Promise.resolve();
            }
            if (stop) {
                const next = finish(getClock(), taskId, minutes, Date.now());
                if (!next) {
                    return Promise.resolve();
                }
                // Done can pause the clock without taking control back from another tab.
                if (sessionRef.current?.kind !== 'handed-off') {
                    sessionRef.current = { kind: 'attached', pausedBy: 'done' };
                }
                return setClock(next);
            }
            if (minutes === 0) {
                return Promise.resolve();
            }
            const next = deduct(getClock(), taskId, minutes, Date.now());
            return next ? setClock(next) : Promise.resolve();
        },
        [taskId, setClock, getClock],
    );
    const reopen = useCallback(() => {
        // A queued restart must not undo the pause on leaving the Reader.
        if (!taskId || alive.current !== taskId) {
            return Promise.resolve();
        }
        const now = Date.now();
        const clock = getClock();
        const running = clock.kind === 'running' && !isExpired(clock, now);
        const current = sessionFor(clock, taskId, running, sessionRef.current);
        if (current.kind !== 'attached' || current.pausedBy !== 'done') {
            return Promise.resolve();
        }
        // Update the session now so pagehide can pause the clock before the next render.
        sessionRef.current = { kind: 'attached', pausedBy: 'nobody' };
        return setClock(start(clock, taskId, now));
    }, [taskId, setClock, getClock]);

    const foreign = useCallback(
        (fresh?: User) =>
            taskId ? foreignClock(currentClock(fresh), taskId, Date.now()) : undefined,
        [taskId, currentClock],
    );
    const switchHere = useCallback(
        (fromTaskId: string) => {
            // Recheck both tasks after a queued switch waits for pending marks.
            if (!taskId || alive.current !== taskId) {
                return Promise.resolve();
            }
            const now = Date.now();
            if (foreignClock(getClock(), taskId, now)?.taskId !== fromTaskId) {
                return Promise.resolve();
            }
            sessionRef.current = { kind: 'attached', pausedBy: 'nobody' };
            announce(taskId);
            return setClock(start(clear(), taskId, now));
        },
        [taskId, setClock, getClock, announce],
    );
    const takeOver = useCallback(async () => {
        await reconcile();
        openedFor.current = undefined;
        setVisit((current) => ({ ...current, handedOff: false }));
    }, [reconcile]);

    return { session, peek, commit, reopen, foreign, switchHere, takeOver };
}
