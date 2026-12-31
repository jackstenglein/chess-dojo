import { Clock, elapsedSeconds, pause } from '@/components/timer/clock';

/**
 * A foreign clock belongs to another task. A handed-off session belongs to another tab.
 * For an attached clock, the pause reason determines when the Reader can resume it.
 */
export type Session =
    | { kind: 'foreign' }
    | { kind: 'handed-off' }
    | { kind: 'attached'; pausedBy: 'nobody' | 'member' | 'reader' | 'done' };

/** The Reader waits this long before pausing the clock in a hidden tab. */
export const HIDDEN_GRACE_MS = 60_000;

/** The Reader can use a clock started in the navigation bar without a task. */
function onTask(clock: Clock, taskId: string): boolean {
    return clock.kind === 'idle' || !clock.taskId || clock.taskId === taskId;
}

/** The provider reports `running` as false for expired clocks, so treat them as paused. */
export function sessionFor(
    clock: Clock,
    taskId: string,
    running: boolean,
    previous: Session | undefined,
): Session {
    if (!onTask(clock, taskId)) {
        return { kind: 'foreign' };
    }
    if (running) {
        return { kind: 'attached', pausedBy: 'nobody' };
    }
    const held = previous?.kind === 'attached' ? previous.pausedBy : undefined;
    // Clearing the clock in the navigation bar also clears the pause from Done.
    if (held === 'reader' || (held === 'done' && clock.kind === 'paused')) {
        return { kind: 'attached', pausedBy: held };
    }
    return { kind: 'attached', pausedBy: 'member' };
}

function deducted(clock: Clock, minutes: number, now: number): Clock {
    switch (clock.kind) {
        case 'idle':
            return clock;
        case 'running':
            return {
                kind: 'running',
                taskId: clock.taskId,
                base: Math.max(0, elapsedSeconds(clock, now) - minutes * 60),
                since: now,
            };
        case 'paused':
            return {
                kind: 'paused',
                taskId: clock.taskId,
                seconds: Math.max(0, clock.seconds - minutes * 60),
            };
    }
}

/**
 * Deducts the posted whole minutes without changing whether the clock runs. Returns undefined for
 * another task's clock.
 */
export function deduct(
    clock: Clock,
    taskId: string,
    minutes: number,
    now: number,
): Clock | undefined {
    return onTask(clock, taskId) ? deducted(clock, minutes, now) : undefined;
}

/**
 * Deducts the posted whole minutes and pauses the clock with the remaining seconds. Returns
 * undefined for an idle clock or another task's clock.
 */
export function finish(
    clock: Clock,
    taskId: string,
    minutes: number,
    now: number,
): Clock | undefined {
    if (!onTask(clock, taskId) || clock.kind === 'idle') {
        return undefined;
    }
    const stopped = pause(deducted(clock, minutes, now), now, taskId);
    // Assign the current task even if the clock was already paused without a task.
    return stopped.kind === 'paused' ? { ...stopped, taskId: stopped.taskId || taskId } : undefined;
}

/** Return the task and whole minutes only if the clock belongs to another task. */
export function foreignClock(
    clock: Clock,
    taskId: string,
    now: number,
): { taskId: string; minutes: number } | undefined {
    if (clock.kind === 'idle' || onTask(clock, taskId)) {
        return undefined;
    }
    return { taskId: clock.taskId, minutes: Math.floor(elapsedSeconds(clock, now) / 60) };
}

/**
 * After posting, deduct the same whole minutes from the latest clock to preserve
 * any time that elapsed during the request.
 */
export function harvest(
    clock: Clock,
    taskId: string,
    now: number,
): { minutes: number; next: Clock } | undefined {
    if (!onTask(clock, taskId)) {
        return undefined;
    }
    const minutes = Math.floor(elapsedSeconds(clock, now) / 60);
    return { minutes, next: deducted(clock, minutes, now) };
}
