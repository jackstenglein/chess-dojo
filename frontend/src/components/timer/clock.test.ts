import { describe, expect, it } from 'vitest';
import {
    checkIn,
    clear,
    Clock,
    clockFrom,
    elapsedSeconds,
    isExpired,
    pause,
    sameClock,
    start,
    toUserFields,
} from './clock';

const NOW = Date.parse('2026-05-27T12:00:00.000Z');
const secondsAgo = (s: number) => NOW - s * 1000;
const running = (taskId: string, base: number, since: number): Clock => ({
    kind: 'running',
    taskId,
    base,
    since,
});
const paused = (taskId: string, seconds: number): Clock => ({ kind: 'paused', taskId, seconds });

describe('clockFrom', () => {
    it('treats a missing user or an empty record as idle', () => {
        expect(clockFrom(undefined)).toEqual({ kind: 'idle' });
        expect(clockFrom({})).toEqual({ kind: 'idle' });
        expect(clockFrom({ timerSeconds: 0, timerStartedAt: '', timerTaskId: '' })).toEqual({
            kind: 'idle',
        });
    });

    it('treats a valid start time as a running clock with the saved seconds', () => {
        expect(
            clockFrom({
                timerSeconds: 60,
                timerStartedAt: '2026-05-27T11:59:30.000Z',
                timerTaskId: 'task-a',
            }),
        ).toEqual(running('task-a', 60, secondsAgo(30)));
        expect(clockFrom({ timerStartedAt: '2026-05-27T12:00:00.000Z' })).toEqual(
            running('', 0, NOW),
        );
    });

    it('treats saved seconds without a start time as a paused clock', () => {
        expect(clockFrom({ timerSeconds: 45, timerTaskId: 'task-a' })).toEqual(
            paused('task-a', 45),
        );
        expect(clockFrom({ timerSeconds: 45 })).toEqual(paused('', 45));
    });

    it('keeps a task with no seconds as paused at zero', () => {
        expect(clockFrom({ timerTaskId: 'task-a' })).toEqual(paused('task-a', 0));
    });

    it('keeps the saved seconds and pauses if the start time is invalid', () => {
        expect(
            clockFrom({ timerSeconds: 90, timerStartedAt: 'garbage', timerTaskId: 'task-a' }),
        ).toEqual(paused('task-a', 90));
    });
});

describe('toUserFields', () => {
    it('clears all three fields for an idle clock', () => {
        expect(toUserFields({ kind: 'idle' })).toEqual({
            timerSeconds: 0,
            timerStartedAt: '',
            timerTaskId: '',
        });
    });

    it('saves seconds and task without a start time for a paused clock', () => {
        expect(toUserFields(paused('task-a', 125))).toEqual({
            timerSeconds: 125,
            timerStartedAt: '',
            timerTaskId: 'task-a',
        });
    });

    it('saves base time, start time and task for a running clock', () => {
        expect(toUserFields(running('task-a', 60, secondsAgo(30)))).toEqual({
            timerSeconds: 60,
            timerStartedAt: '2026-05-27T11:59:30.000Z',
            timerTaskId: 'task-a',
        });
    });

    it('round-trips all three clock states through clockFrom', () => {
        const clocks: Clock[] = [
            { kind: 'idle' },
            paused('task-a', 125),
            running('task-a', 60, secondsAgo(30)),
        ];
        for (const clock of clocks) {
            expect(clockFrom(toUserFields(clock))).toEqual(clock);
        }
    });
});

describe('isExpired', () => {
    it('returns true only for running clocks over ten minutes past their last check-in', () => {
        expect(isExpired(running('task-a', 0, secondsAgo(11 * 60)), NOW)).toBe(true);
        expect(isExpired(running('task-a', 0, secondsAgo(10 * 60)), NOW)).toBe(false);
        expect(isExpired(running('task-a', 0, secondsAgo(30)), NOW)).toBe(false);
        expect(isExpired(paused('task-a', 600), NOW)).toBe(false);
        expect(isExpired({ kind: 'idle' }, NOW)).toBe(false);
    });
});

describe('elapsedSeconds', () => {
    it('is zero when idle', () => {
        expect(elapsedSeconds({ kind: 'idle' }, NOW)).toBe(0);
    });

    it('returns the saved seconds when paused', () => {
        expect(elapsedSeconds(paused('task-a', 125), NOW)).toBe(125);
    });

    it('adds the whole seconds since the start while running', () => {
        expect(elapsedSeconds(running('task-a', 60, secondsAgo(30)), NOW)).toBe(90);
        expect(elapsedSeconds(running('task-a', 60, secondsAgo(30.9)), NOW)).toBe(90);
    });

    it('returns the last saved total after expiry', () => {
        expect(elapsedSeconds(running('task-a', 600, secondsAgo(11 * 60)), NOW)).toBe(600);
    });

    it('ignores a start time in the future', () => {
        expect(elapsedSeconds(running('task-a', 60, NOW + 5000), NOW)).toBe(60);
    });
});

describe('sameClock', () => {
    it('is true for clocks that write the same fields', () => {
        expect(sameClock(running('task-a', 60, NOW), running('task-a', 60, NOW))).toBe(true);
        expect(sameClock(paused('task-a', 60), paused('task-a', 60))).toBe(true);
        expect(sameClock({ kind: 'idle' }, { kind: 'idle' })).toBe(true);
    });

    it('is false when the seconds, the start or the task differ', () => {
        const base = running('task-a', 60, NOW);
        expect(sameClock(base, running('task-a', 61, NOW))).toBe(false);
        expect(sameClock(base, running('task-a', 60, NOW + 1000))).toBe(false);
        expect(sameClock(base, running('task-b', 60, NOW))).toBe(false);
        expect(sameClock(base, paused('task-a', 60))).toBe(false);
    });
});

describe('start', () => {
    it('starts the assigned task at zero', () => {
        expect(start({ kind: 'idle' }, 'task-a', NOW)).toEqual(running('task-a', 0, NOW));
    });

    it('starts an idle clock without assigning a task', () => {
        expect(start({ kind: 'idle' }, undefined, NOW)).toEqual(running('', 0, NOW));
    });

    it('resumes a paused clock on the same task with its saved seconds', () => {
        expect(start(paused('task-a', 125), undefined, NOW)).toEqual(running('task-a', 125, NOW));
        expect(start(paused('task-a', 125), 'task-a', NOW)).toEqual(running('task-a', 125, NOW));
    });

    it('starts another task from zero', () => {
        expect(start(paused('task-a', 125), 'task-b', NOW)).toEqual(running('task-b', 0, NOW));
        expect(start(running('task-a', 60, secondsAgo(30)), 'task-b', NOW)).toEqual(
            running('task-b', 0, NOW),
        );
    });

    it('keeps elapsed time when assigning a task to a clock', () => {
        expect(start(paused('', 45), 'task-a', NOW)).toEqual(running('task-a', 45, NOW));
    });

    it('saves elapsed time when restarting the current task', () => {
        expect(start(running('task-a', 60, secondsAgo(30)), 'task-a', NOW)).toEqual(
            running('task-a', 90, NOW),
        );
    });
});

describe('pause', () => {
    it('saves the elapsed seconds of a running clock', () => {
        expect(pause(running('task-a', 60, secondsAgo(30)), NOW)).toEqual(paused('task-a', 90));
    });

    it('keeps only the last saved total for an expired clock', () => {
        expect(pause(running('task-a', 600, secondsAgo(11 * 60)), NOW)).toEqual(
            paused('task-a', 600),
        );
    });

    it('leaves a paused or idle clock as it is', () => {
        expect(pause(paused('task-a', 125), NOW)).toEqual(paused('task-a', 125));
        expect(pause({ kind: 'idle' }, NOW)).toEqual({ kind: 'idle' });
    });

    it('assigns the pausing task only if the clock has no task', () => {
        expect(pause(running('', 0, secondsAgo(45)), NOW, 'task-b')).toEqual(paused('task-b', 45));
        expect(pause(running('task-a', 0, secondsAgo(45)), NOW, 'task-b')).toEqual(
            paused('task-a', 45),
        );
    });
});

describe('clear', () => {
    it('clears to idle', () => {
        expect(clear()).toEqual({ kind: 'idle' });
    });
});

describe('checkIn', () => {
    it('saves elapsed time and resets the start time of a running clock', () => {
        expect(checkIn(running('task-a', 60, secondsAgo(300)), NOW)).toEqual(
            running('task-a', 360, NOW),
        );
    });

    it('pauses an expired clock at the last saved total', () => {
        expect(checkIn(running('task-a', 600, secondsAgo(11 * 60)), NOW)).toEqual(
            paused('task-a', 600),
        );
    });

    it('leaves a paused or idle clock as it is', () => {
        expect(checkIn(paused('task-a', 125), NOW)).toEqual(paused('task-a', 125));
        expect(checkIn({ kind: 'idle' }, NOW)).toEqual({ kind: 'idle' });
    });
});
