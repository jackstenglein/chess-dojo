'use client';

import { useApi } from '@/api/Api';
import { useRequirement } from '@/api/cache/requirements';
import { useAuth } from '@/auth/Auth';
import { formatTime } from '@/board/pgn/boardTools/underboard/clock/ClockUsage';
import { CustomTask, Requirement } from '@/database/requirement';
import { useTranslations } from 'next-intl';
import { createContext, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    CHECK_IN_MS,
    checkIn,
    clear,
    Clock,
    clockFrom,
    elapsedSeconds,
    EXPIRY_MS,
    isExpired,
    pause,
    sameClock,
    sameRun,
    start,
    toUserFields,
} from './clock';

/** Regex which matches the timer in the title of the page */
const TIMER_TITLE_REGEX = /^[\d:]+ - /;

const RETRY_MS = 60_000;

/** Components that use only the controls can skip per-second renders. */
export interface TimerControls {
    isRunning: boolean;
    isPaused: boolean;
    task?: Requirement | CustomTask;
    showTask: boolean;
    setShowTask: (v: boolean) => void;
    onStart: (taskId?: string) => void;
    onPause: (taskId?: string, showDialog?: boolean) => void;
    onToggle: (taskId?: string) => void;
    onClear: () => void;
    /** The clock for this render changes only when the user's timer fields change. */
    clock: Clock;
    /** Resolves when the save request finishes. */
    setClock: (next: Clock) => Promise<void>;
    /** Returns the latest clock, including changes made since the last render. */
    getClock: () => Clock;
    /**
     * Sync the clock with the server. Return undefined if the request fails or the local
     * clock changes before the response arrives.
     */
    reconcile: () => Promise<Clock | undefined>;
}

/** Updates once per second while the timer runs. */
export interface Timer extends TimerControls {
    timerSeconds: number;
    /** Uses the same elapsed time as the displayed clock. */
    getLabel: (taskId?: string) => string;
}

export const TimerControlsContext = createContext<TimerControls>(null as unknown as TimerControls);
export const TimerContext = createContext<Timer>(null as unknown as Timer);

/**
 * Renders a provider for the timer context to allow syncing timer details
 * between different components.
 */
export function TimerContextProvider({ children }: { children: ReactNode }) {
    const t = useTranslations('timer');
    const { user, updateUser } = useAuth();
    const api = useApi();
    const [{ now, live }, setTick] = useState<{ now: number; live?: Clock }>(() => ({
        now: Date.now(),
    }));
    const [showTask, setShowTask] = useState(false);
    const { requirement } = useRequirement(user?.timerTaskId);
    const customTask = user?.customTasks?.find((ct) => ct.id === user.timerTaskId);
    const task = customTask || requirement;

    const { timerSeconds: seconds, timerStartedAt: startedAt, timerTaskId } = user ?? {};
    const saved = useMemo(
        () => clockFrom({ timerSeconds: seconds, timerStartedAt: startedAt, timerTaskId }),
        [seconds, startedAt, timerTaskId],
    );
    const clock = useMemo<Clock>(
        () => (saved.kind === 'running' && sameRun(live, saved) ? { ...saved, live: true } : saved),
        [saved, live],
    );
    const expired = isExpired(clock, now);
    const isRunning = clock.kind === 'running' && !expired;
    // Show an expired clock as paused to keep the timer from flickering during the update.
    const isPaused = (clock.kind === 'paused' && clock.seconds > 0) || expired;
    const timerSeconds = elapsedSeconds(clock, now);
    const since = clock.kind === 'running' ? clock.since : undefined;

    // Callbacks must see pending writes before React commits the next render.
    const latest = useRef({ clock, isRunning, task, api, dirty: false });
    useEffect(() => {
        const { clock: written, dirty } = latest.current;
        latest.current = { clock: dirty ? written : clock, isRunning, task, api, dirty: false };
    });

    // Send writes one at a time so the server applies them in order.
    const chain = useRef<Promise<void>>(Promise.resolve());
    const generation = useRef(0);
    const lastWritten = useRef<Clock | undefined>(undefined);
    const ops = useMemo(() => {
        const getClock = () => latest.current.clock;
        const save = (next: Clock) => {
            const fields = toUserFields(next);
            lastWritten.current = next;
            const gen = ++generation.current;
            // The API applies each response to the user record, even after a newer local write.
            const onDone = () => {
                if (gen !== generation.current && lastWritten.current) {
                    updateUser(toUserFields(lastWritten.current));
                }
            };
            // Use keepalive so the Reader can save a pause during page unload.
            const request = chain.current
                .then(() => latest.current.api.updateUser(fields, undefined, { keepalive: true }))
                .then(onDone);
            chain.current = request.catch(() => undefined);
            return request;
        };
        const write = (next: Clock) => {
            latest.current.clock = next;
            latest.current.dirty = true;
            setTick({ now: Date.now() });
            updateUser(toUserFields(next));
            void save(next);
            return chain.current;
        };
        const onOtherTask = (taskId?: string) => {
            const clock = getClock();
            return clock.kind !== 'idle' && !!clock.taskId && taskId !== clock.taskId;
        };
        const onStart = (taskId?: string) => void write(start(getClock(), taskId, Date.now()));
        const onPause = (taskId?: string, openDialog?: boolean) => {
            void write(pause(getClock(), Date.now(), taskId));
            if (openDialog && latest.current.task) {
                setShowTask(true);
            }
        };
        const reconcile = async () => {
            const before = getClock();
            await chain.current;
            const fetched = await latest.current.api.getUser().catch(() => undefined);
            if (!fetched || !sameClock(getClock(), before)) {
                return undefined;
            }
            updateUser(fetched.data);
            return clockFrom(fetched.data, getClock());
        };
        return {
            onStart,
            onPause,
            onToggle: (taskId?: string) => {
                if (!onOtherTask(taskId) && latest.current.isRunning) {
                    onPause(taskId, true);
                } else {
                    onStart(taskId);
                }
            },
            onClear: () => void write(clear()),
            setClock: write,
            getClock,
            reconcile,
            // Advance the check-in timestamp only after the server accepts the save.
            renew: (clock: Clock) => save(checkIn(clock, Date.now())),
        };
    }, [updateUser]);

    useEffect(() => {
        if (!isRunning) {
            return;
        }
        // During an outage, regular ticks show that the tab stayed awake.
        const tick = () => {
            const time = Date.now();
            setTick((prev) => ({
                now: time,
                live:
                    !isExpired(saved, time) ||
                    (sameRun(prev.live, saved) && time - prev.now <= EXPIRY_MS)
                        ? saved
                        : undefined,
            }));
        };
        tick();
        const id = setInterval(tick, 1000);
        return () => clearInterval(id);
    }, [isRunning, saved]);

    useEffect(() => {
        const title = document.title.replace(TIMER_TITLE_REGEX, '');
        document.title = isRunning ? `${formatTime(timerSeconds)} - ${title}` : title;
    }, [isRunning, timerSeconds]);

    // Keep the check-in schedule across reloads. Retry until `since` changes.
    useEffect(() => {
        if (!isRunning || since === undefined) {
            return;
        }
        let cancelled = false;
        const renew = async () => {
            const current = await ops.reconcile();
            if (cancelled) return;
            // Another tab may have paused, reset or switched tasks.
            if (current) {
                if (current.kind !== 'running' || !sameClock(current, ops.getClock())) return;
                try {
                    await ops.renew(current);
                    return;
                } catch {
                    // Read again in case the server saved the check-in but the response was lost.
                }
            }
            if (!cancelled) id = setTimeout(() => void renew(), RETRY_MS);
        };
        let id = setTimeout(() => void renew(), Math.max(0, CHECK_IN_MS - (Date.now() - since)));
        return () => {
            cancelled = true;
            clearTimeout(id);
        };
    }, [isRunning, since, ops, saved]);

    // The same expired record can load twice. Save the pause only once per start time.
    const repaired = useRef<number | undefined>(undefined);
    useEffect(() => {
        if (!expired || since === undefined || repaired.current === since) {
            return;
        }
        repaired.current = since;
        // A child's effect in this commit may have started the clock already.
        const current = ops.getClock();
        if (!isExpired(current, Date.now())) {
            return;
        }
        void ops.setClock(checkIn(current, Date.now()));
    }, [expired, since, ops]);

    const controls = useMemo<TimerControls>(
        () => ({ ...ops, clock, isRunning, isPaused, task, showTask, setShowTask }),
        [ops, clock, isRunning, isPaused, task, showTask],
    );
    const held = clock.kind === 'idle' ? '' : clock.taskId;
    const getLabel = useCallback(
        (taskId?: string) => {
            if (held && taskId !== held) {
                return t('clearAndRestart');
            }
            if (isRunning) {
                return t('pauseTimer', { time: formatTime(timerSeconds) });
            }
            if (timerSeconds) {
                return t('resumeTimer', { time: formatTime(timerSeconds) });
            }
            return t('startTimer');
        },
        [held, isRunning, timerSeconds, t],
    );
    const timer = useMemo<Timer>(
        () => ({ ...controls, timerSeconds, getLabel }),
        [controls, timerSeconds, getLabel],
    );

    return (
        <TimerControlsContext value={controls}>
            <TimerContext value={timer}>{children}</TimerContext>
        </TimerControlsContext>
    );
}
