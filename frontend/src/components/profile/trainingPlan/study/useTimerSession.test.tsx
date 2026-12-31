import { Clock, isExpired } from '@/components/timer/clock';
import { TimerControls, TimerControlsContext } from '@/components/timer/TimerContext';
import { User } from '@/database/user';
import { act, cleanup, renderHook } from '@testing-library/react';
import { ReactNode, StrictMode, useMemo, useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTimerSession } from './useTimerSession';

const NOW = Date.parse('2026-10-24T18:00:00.000Z');
const secondsAgo = (s: number) => NOW - s * 1000;
const running = (taskId: string, base: number, since: number): Clock => ({
    kind: 'running',
    taskId,
    base,
    since,
});
const paused = (taskId: string, seconds: number): Clock => ({ kind: 'paused', taskId, seconds });
const idle: Clock = { kind: 'idle' };

let visibility: DocumentVisibilityState = 'visible';
/** Changes tab visibility and waits for any request to resume the clock. */
const show = (state: DocumentVisibilityState) =>
    act(() => {
        visibility = state;
        document.dispatchEvent(new Event('visibilitychange'));
        return Promise.resolve();
    });
const pageShow = () =>
    act(() => {
        window.dispatchEvent(new Event('pageshow'));
        return Promise.resolve();
    });
const pageHide = () =>
    act(() => {
        window.dispatchEvent(new Event('pagehide'));
    });
const advance = (ms: number) =>
    act(() => {
        vi.advanceTimersByTime(ms);
    });

function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((res) => {
        resolve = res;
    });
    return { promise, resolve };
}

interface Props {
    taskId: string | undefined;
    enabled: boolean;
}
const ON_TASK_A: Props = { taskId: 'task-a', enabled: true };

/**
 * The provider re-renders consumers when the test or the timer controls change the clock. By
 * default, `reconcile` returns the current clock. Tests can supply a different server record.
 */
function mount(initial: Clock, props: Props = ON_TASK_A, { strict = false } = {}) {
    let clock = initial;
    const listeners = new Set<() => void>();
    const change = (next: Clock) => {
        clock = next;
        listeners.forEach((notify) => notify());
    };
    const setClock = vi.fn((next: Clock) => {
        change(next);
        return Promise.resolve();
    });
    const getClock = () => clock;
    const reconcile = vi.fn(() => Promise.resolve<Clock | undefined>(clock));
    function Provider({ children }: { children: ReactNode }) {
        const current = useSyncExternalStore(
            (notify) => {
                listeners.add(notify);
                return () => listeners.delete(notify);
            },
            () => clock,
        );
        const value = useMemo(
            () =>
                ({
                    clock: current,
                    isRunning: current.kind === 'running' && !isExpired(current, Date.now()),
                    setClock,
                    getClock,
                    reconcile,
                }) as unknown as TimerControls,
            [current],
        );
        return (
            <TimerControlsContext.Provider value={value}>{children}</TimerControlsContext.Provider>
        );
    }
    const wrapper = strict
        ? ({ children }: { children: ReactNode }) => (
              <StrictMode>
                  <Provider>{children}</Provider>
              </StrictMode>
          )
        : Provider;
    const rendered = renderHook((p: Props) => useTimerSession(p.taskId, p.enabled), {
        wrapper,
        initialProps: props,
    });
    return {
        ...rendered,
        setClock,
        reconcile,
        clock: getClock,
        /** Simulates a member changing the clock outside the Reader. */
        member: (next: Clock) => act(() => change(next)),
        /** Simulates a clock update from another device. */
        server: (next: Clock) =>
            reconcile.mockImplementationOnce(() => {
                change(next);
                return Promise.resolve(next);
            }),
    };
}

beforeEach(() => {
    // Keep setImmediate on the real event loop so BroadcastChannel can deliver messages.
    vi.useFakeTimers({
        toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
    vi.setSystemTime(NOW);
    visibility = 'visible';
    Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => visibility,
    });
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('useTimerSession at open', () => {
    it("resumes the task's clock from the saved seconds", () => {
        const { result, setClock } = mount(paused('task-a', 100));
        expect(setClock.mock.calls).toEqual([[running('task-a', 100, NOW)]]);
        expect(result.current.session).toEqual({ kind: 'attached', pausedBy: 'nobody' });
    });

    it('starts an idle clock on the task', () => {
        const { setClock } = mount(idle);
        expect(setClock.mock.calls).toEqual([[running('task-a', 0, NOW)]]);
    });

    it('resumes an expired clock from its last check-in', () => {
        const { setClock } = mount(running('task-a', 600, secondsAgo(11 * 60)));
        expect(setClock.mock.calls).toEqual([[running('task-a', 600, NOW)]]);
    });

    it('adopts a running clock on the task without a write', () => {
        const { result, setClock } = mount(running('task-a', 10, secondsAgo(30)));
        expect(setClock).not.toHaveBeenCalled();
        expect(result.current.session).toEqual({ kind: 'attached', pausedBy: 'nobody' });
    });

    it('assigns a running clock to the task without losing elapsed time', () => {
        const { result, setClock } = mount(running('', 10, secondsAgo(30)));
        expect(setClock.mock.calls).toEqual([[running('task-a', 40, NOW)]]);
        expect(result.current.session).toEqual({ kind: 'attached', pausedBy: 'nobody' });
    });

    it('assigns a paused clock to the task and resumes it with the saved time', () => {
        const { setClock } = mount(paused('', 100));
        expect(setClock.mock.calls).toEqual([[running('task-a', 100, NOW)]]);
    });

    it("leaves another task's clock alone", () => {
        const { result, setClock, unmount } = mount(paused('task-b', 100));
        expect(result.current.session).toEqual({ kind: 'foreign' });
        unmount();
        advance(0);
        expect(setClock).not.toHaveBeenCalled();
    });

    it('waits until it is enabled, then opens once', () => {
        const { setClock, rerender } = mount(paused('task-a', 100), {
            ...ON_TASK_A,
            enabled: false,
        });
        expect(setClock).not.toHaveBeenCalled();
        rerender({ taskId: 'task-a', enabled: true });
        rerender({ taskId: 'task-a', enabled: true });
        expect(setClock.mock.calls).toEqual([[running('task-a', 100, NOW)]]);
    });

    it('opens a new session when the task returns', () => {
        const { setClock, rerender } = mount(running('task-a', 10, secondsAgo(30)));
        rerender({ taskId: undefined, enabled: true });
        advance(0);
        expect(setClock.mock.calls).toEqual([[paused('task-a', 40)]]);
        rerender({ taskId: 'task-a', enabled: true });
        expect(setClock.mock.calls).toEqual([[paused('task-a', 40)], [running('task-a', 40, NOW)]]);
    });

    it('has no session without a task', () => {
        const { result, setClock } = mount(paused('task-a', 100), {
            taskId: undefined,
            enabled: true,
        });
        expect(result.current.session).toBeUndefined();
        expect(result.current.peek()).toBe(0);
        expect(setClock).not.toHaveBeenCalled();
    });
});

describe('useTimerSession in Strict Mode', () => {
    it('does not pause a running clock when the effects are replayed', () => {
        const { setClock } = mount(running('task-a', 10, secondsAgo(30)), ON_TASK_A, {
            strict: true,
        });
        advance(0);
        expect(setClock).not.toHaveBeenCalled();
    });

    it('opens a paused clock once when the effects are replayed', () => {
        const { setClock } = mount(paused('task-a', 100), ON_TASK_A, { strict: true });
        advance(0);
        expect(setClock.mock.calls).toEqual([[running('task-a', 100, NOW)]]);
    });
});

describe('useTimerSession while hidden and visible', () => {
    it('pauses after one minute in a hidden tab and resumes when the tab becomes visible', async () => {
        const { result, setClock, reconcile } = mount(running('task-a', 10, secondsAgo(30)));
        await show('hidden');
        advance(59_000);
        expect(setClock).not.toHaveBeenCalled();
        advance(1_000);
        expect(setClock.mock.calls).toEqual([[paused('task-a', 100)]]);
        expect(result.current.session).toEqual({ kind: 'attached', pausedBy: 'reader' });

        await show('visible');
        expect(reconcile).toHaveBeenCalledTimes(1);
        expect(setClock.mock.calls).toEqual([
            [paused('task-a', 100)],
            [running('task-a', 100, NOW + 60_000)],
        ]);
        expect(result.current.session).toEqual({ kind: 'attached', pausedBy: 'nobody' });
    });

    it('pauses a clock it started while hidden, with no visibility event', () => {
        visibility = 'hidden';
        const { setClock } = mount(paused('task-a', 100));
        expect(setClock.mock.calls).toEqual([[running('task-a', 100, NOW)]]);
        advance(60_000);
        expect(setClock.mock.calls).toEqual([
            [running('task-a', 100, NOW)],
            [paused('task-a', 160)],
        ]);
    });

    it('writes nothing when shown again within the grace period', async () => {
        const { setClock, reconcile } = mount(running('task-a', 10, secondsAgo(30)));
        await show('hidden');
        advance(30_000);
        await show('visible');
        advance(60_000);
        expect(setClock).not.toHaveBeenCalled();
        expect(reconcile).not.toHaveBeenCalled();
    });

    it('respects a manual pause when the tab becomes visible', async () => {
        const { result, setClock, member } = mount(running('task-a', 10, secondsAgo(30)));
        member(paused('task-a', 40));
        expect(result.current.session).toEqual({ kind: 'attached', pausedBy: 'member' });
        await show('hidden');
        advance(60_000);
        await show('visible');
        expect(setClock).not.toHaveBeenCalled();
    });

    it("cancels the scheduled pause when the member pauses the hidden tab's clock", async () => {
        const { setClock, member } = mount(running('task-a', 10, secondsAgo(30)));
        await show('hidden');
        advance(30_000);
        member(paused('task-a', 70));
        advance(30_000);
        await show('visible');
        expect(setClock).not.toHaveBeenCalled();
    });

    it('resumes a clock the member restarted after the Reader paused it', async () => {
        const { result, setClock, member } = mount(running('task-a', 10, secondsAgo(30)));
        await show('hidden');
        advance(60_000);
        member(running('task-a', 100, NOW + 60_000));
        expect(result.current.session).toEqual({ kind: 'attached', pausedBy: 'nobody' });
        await show('visible');
        expect(setClock.mock.calls).toEqual([[paused('task-a', 100)]]);
    });

    it('resumes on pageshow after a restore from the back-forward cache', async () => {
        const { setClock } = mount(running('task-a', 10, secondsAgo(30)));
        pageHide();
        expect(setClock.mock.calls).toEqual([[paused('task-a', 40)]]);
        await pageShow();
        expect(setClock.mock.calls).toEqual([[paused('task-a', 40)], [running('task-a', 40, NOW)]]);
    });
});

describe('useTimerSession reads the record before it resumes', () => {
    async function pausedByReader() {
        const mounted = mount(running('task-a', 10, secondsAgo(30)));
        await show('hidden');
        advance(60_000);
        expect(mounted.setClock.mock.calls).toEqual([[paused('task-a', 100)]]);
        return mounted;
    }

    it('treats a clock moved to another task as foreign and leaves it unchanged', async () => {
        const { result, setClock, server } = await pausedByReader();
        server(paused('task-b', 30));
        await show('visible');
        expect(setClock.mock.calls).toEqual([[paused('task-a', 100)]]);
        expect(result.current.session).toEqual({ kind: 'foreign' });
    });

    it('resumes from the seconds saved on the server', async () => {
        const { setClock, server } = await pausedByReader();
        server(paused('task-a', 250));
        await show('visible');
        expect(setClock.mock.calls).toEqual([
            [paused('task-a', 100)],
            [running('task-a', 250, NOW + 60_000)],
        ]);
    });

    it("uses the server's running clock without a write", async () => {
        const { result, setClock, server } = await pausedByReader();
        server(running('task-a', 100, NOW + 30_000));
        await show('visible');
        expect(setClock.mock.calls).toEqual([[paused('task-a', 100)]]);
        expect(result.current.session).toEqual({ kind: 'attached', pausedBy: 'nobody' });
    });

    it('writes nothing when the record cannot be read', async () => {
        const { result, setClock, reconcile } = await pausedByReader();
        reconcile.mockResolvedValueOnce(undefined);
        await show('visible');
        expect(setClock.mock.calls).toEqual([[paused('task-a', 100)]]);
        expect(result.current.session).toEqual({ kind: 'attached', pausedBy: 'reader' });
    });

    it('cancels the restart if the tab hides during the fetch', async () => {
        const { setClock, reconcile } = await pausedByReader();
        const fetch = deferred<Clock | undefined>();
        reconcile.mockImplementationOnce(() => fetch.promise);
        await show('visible');
        expect(reconcile).toHaveBeenCalledTimes(1);
        await show('hidden');
        await act(() => {
            fetch.resolve(paused('task-a', 100));
            return Promise.resolve();
        });
        expect(setClock.mock.calls).toEqual([[paused('task-a', 100)]]);
    });
});

describe('useTimerSession on leave', () => {
    it('pauses a running clock on unmount', () => {
        const { setClock, unmount } = mount(running('task-a', 10, secondsAgo(30)));
        unmount();
        expect(setClock).not.toHaveBeenCalled();
        advance(0);
        expect(setClock.mock.calls).toEqual([[paused('task-a', 40)]]);
    });

    it('writes nothing on unmount when the member paused the clock', () => {
        const { setClock, member, unmount } = mount(running('task-a', 10, secondsAgo(30)));
        member(paused('task-a', 40));
        unmount();
        advance(0);
        expect(setClock).not.toHaveBeenCalled();
    });

    it("pauses the previous task's clock and treats it as foreign on the new task", () => {
        const { result, setClock, rerender } = mount(running('task-a', 10, secondsAgo(30)));
        rerender({ taskId: 'task-b', enabled: true });
        advance(0);
        expect(setClock.mock.calls).toEqual([[paused('task-a', 40)]]);
        expect(result.current.session).toEqual({ kind: 'foreign' });
    });

    it('records a Reader pause on pagehide', () => {
        const { result, setClock } = mount(running('task-a', 10, secondsAgo(30)));
        pageHide();
        expect(setClock.mock.calls).toEqual([[paused('task-a', 40)]]);
        expect(result.current.session).toEqual({ kind: 'attached', pausedBy: 'reader' });
    });

    it('skips the write on pagehide if the clock is paused', () => {
        const { setClock, member } = mount(running('task-a', 10, secondsAgo(30)));
        member(paused('task-a', 40));
        pageHide();
        expect(setClock).not.toHaveBeenCalled();
    });
});

describe('useTimerSession peek and commit', () => {
    it('keeps elapsed time when the server still reports the original start time', () => {
        const since = secondsAgo(11 * 60);
        const { result } = mount({
            kind: 'running',
            taskId: 'task-a',
            base: 12,
            since,
            live: true,
        });
        const fetched = {
            timerStartedAt: new Date(since).toISOString(),
            timerSeconds: 12,
            timerTaskId: 'task-a',
        } as User;
        expect(result.current.peek(fetched)).toBe(11);
        expect(result.current.peek({ ...fetched, timerStartedAt: '', timerSeconds: 90 })).toBe(1);
    });

    it('distinguishes a missed check-in from a timer restart', () => {
        const { result } = mount({
            kind: 'running',
            taskId: 'task-a',
            base: 0,
            since: secondsAgo(16 * 60),
            live: true,
        });
        const fetched = {
            timerStartedAt: new Date(secondsAgo(11 * 60)).toISOString(),
            timerSeconds: 300,
            timerTaskId: 'task-a',
        } as User;
        expect(result.current.peek(fetched)).toBe(16);
        expect(result.current.peek({ ...fetched, timerSeconds: 0 })).toBe(0);
        expect(result.current.peek({ ...fetched, timerTaskId: 'task-b' })).toBe(0);
    });

    it('checks the latest task and minutes before switching a running clock', () => {
        const { result } = mount({
            kind: 'running',
            taskId: 'task-b',
            base: 0,
            since: secondsAgo(16 * 60),
            live: true,
        });
        const fetched = {
            timerStartedAt: new Date(secondsAgo(11 * 60)).toISOString(),
            timerSeconds: 300,
            timerTaskId: 'task-b',
        } as User;
        expect(result.current.foreign(fetched)).toEqual({ taskId: 'task-b', minutes: 16 });
        expect(result.current.foreign({ ...fetched, timerStartedAt: '' })).toEqual({
            taskId: 'task-b',
            minutes: 5,
        });
        expect(result.current.foreign({ ...fetched, timerTaskId: 'task-c' })).toEqual({
            taskId: 'task-c',
            minutes: 5,
        });
        expect(result.current.foreign({ ...fetched, timerTaskId: 'task-a' })).toBeUndefined();
    });

    it('reads minutes from the supplied record even when the local clock differs', () => {
        const { result } = mount(running('task-a', 479, NOW));
        const fetched = { timerTaskId: 'task-a', timerSeconds: 125, timerStartedAt: '' } as User;
        expect(result.current.peek(fetched)).toBe(2);
        expect(result.current.peek()).toBe(7);
        const elsewhere = { timerTaskId: 'task-b', timerSeconds: 125, timerStartedAt: '' } as User;
        expect(result.current.peek(elsewhere)).toBe(0);
    });

    it('deducts the posted minutes from the clock at commit time', async () => {
        const { result, setClock } = mount(running('task-a', 479, NOW));
        advance(65_000);
        await act(() => result.current.commit(7, { stop: false }));
        expect(setClock.mock.calls).toEqual([[running('task-a', 124, NOW + 65_000)]]);
    });

    it('preserves a manual pause during the request', async () => {
        const { result, setClock, member } = mount(running('task-a', 479, NOW));
        member(paused('task-a', 500));
        await act(() => result.current.commit(7, { stop: false }));
        expect(setClock.mock.calls).toEqual([[paused('task-a', 80)]]);
    });

    it('commits nothing when the clock moved to another task', async () => {
        const { result, setClock, member } = mount(running('task-a', 479, NOW));
        member(running('task-b', 0, NOW));
        await act(() => result.current.commit(7, { stop: false }));
        expect(setClock).not.toHaveBeenCalled();
    });

    it('commits nothing for zero minutes', async () => {
        const { result, setClock, member } = mount(running('task-a', 30, NOW));
        member(paused('task-a', 30));
        await expect(result.current.commit(0, { stop: false })).resolves.toBeUndefined();
        expect(setClock).not.toHaveBeenCalled();
    });

    it('resolves after the clock update finishes', async () => {
        const { result, setClock } = mount(running('task-a', 479, NOW));
        const written = deferred<undefined>();
        setClock.mockImplementationOnce(() => written.promise);
        let settled = false;
        act(() => {
            void result.current.commit(7, { stop: false }).then(() => {
                settled = true;
            });
        });
        await act(() => Promise.resolve());
        expect(settled).toBe(false);
        await act(() => {
            written.resolve(undefined);
            return Promise.resolve();
        });
        expect(settled).toBe(true);
    });
});

describe('useTimerSession when Done stops the clock', () => {
    const done = { kind: 'attached', pausedBy: 'done' };
    async function stoppedByDone() {
        const mounted = mount(running('task-a', 479, NOW));
        await act(() => mounted.result.current.commit(7, { stop: true }));
        expect(mounted.setClock.mock.calls).toEqual([[paused('task-a', 59)]]);
        expect(mounted.result.current.session).toEqual(done);
        return mounted;
    }

    it('pauses with the remaining seconds and records Done as the reason', async () => {
        await stoppedByDone();
    });

    it('deducts posted minutes from a clock the member already paused', async () => {
        const { result, setClock, member } = mount(running('task-a', 479, NOW));
        member(paused('task-a', 125));
        await act(() => result.current.commit(2, { stop: true }));
        expect(setClock.mock.calls).toEqual([[paused('task-a', 5)]]);
        expect(result.current.session).toEqual(done);
    });

    it('pauses even when there are no whole minutes to deduct', async () => {
        const { result, setClock } = mount(running('task-a', 30, NOW));
        await act(() => result.current.commit(0, { stop: true }));
        expect(setClock.mock.calls).toEqual([[paused('task-a', 30)]]);
        expect(result.current.session).toEqual(done);
    });

    it('leaves the clock on the other task without a write', async () => {
        const { result, setClock, member } = mount(running('task-a', 479, NOW));
        member(running('task-b', 0, NOW));
        await act(() => result.current.commit(7, { stop: true }));
        expect(setClock).not.toHaveBeenCalled();
        expect(result.current.session).toEqual({ kind: 'foreign' });
    });

    it('resumes from the remaining seconds when another game opens in the task', async () => {
        const { result, setClock } = await stoppedByDone();
        advance(10_000);
        await act(() => result.current.reopen());
        expect(setClock.mock.calls).toEqual([
            [paused('task-a', 59)],
            [running('task-a', 59, NOW + 10_000)],
        ]);
        expect(result.current.session).toEqual({ kind: 'attached', pausedBy: 'nobody' });
    });

    it('resumes after Done even if the Reader renders before the clock update', async () => {
        const { result, rerender, setClock, member } = mount(running('task-a', 65, NOW));
        setClock.mockResolvedValueOnce(undefined);
        await act(() => result.current.commit(1, { stop: true }));
        rerender(ON_TASK_A);
        member(paused('task-a', 5));

        await act(() => result.current.reopen());
        expect(setClock.mock.calls).toEqual([[paused('task-a', 5)], [running('task-a', 5, NOW)]]);
    });

    it('preserves a manual pause when another game opens', async () => {
        const { result, setClock, member } = mount(running('task-a', 10, secondsAgo(30)));
        member(paused('task-a', 40));
        await act(() => result.current.reopen());
        expect(setClock).not.toHaveBeenCalled();
        expect(result.current.session).toEqual({ kind: 'attached', pausedBy: 'member' });
    });

    it('leaves a running clock alone when another game opens', async () => {
        const { result, setClock } = mount(running('task-a', 10, secondsAgo(30)));
        await act(() => result.current.reopen());
        expect(setClock).not.toHaveBeenCalled();
        expect(result.current.session).toEqual({ kind: 'attached', pausedBy: 'nobody' });
    });

    it('keeps the clock idle on the next game if the member cleared it after Done', async () => {
        const { result, setClock, member, clock } = await stoppedByDone();
        member(idle);
        expect(result.current.session).toEqual({ kind: 'attached', pausedBy: 'member' });
        await act(() => result.current.reopen());
        expect(setClock.mock.calls).toEqual([[paused('task-a', 59)]]);
        expect(clock()).toEqual(idle);
    });

    it('skips a queued restart after the Reader unmounts', async () => {
        const { result, setClock, unmount } = await stoppedByDone();
        unmount();
        await act(() => result.current.reopen());
        expect(setClock.mock.calls).toEqual([[paused('task-a', 59)]]);
    });

    it('pauses on pagehide right after a reopen, before the next render', async () => {
        const { result, setClock } = await stoppedByDone();
        await act(() => {
            const started = result.current.reopen();
            window.dispatchEvent(new Event('pagehide'));
            return started;
        });
        expect(setClock.mock.calls).toEqual([
            [paused('task-a', 59)],
            [running('task-a', 59, NOW)],
            [paused('task-a', 59)],
        ]);
    });

    it('stays paused if the member clicks Done while the tab fetches the clock', async () => {
        const { result, setClock, reconcile } = mount(running('task-a', 30, NOW));
        await show('hidden');
        advance(60_000);
        expect(setClock.mock.calls).toEqual([[paused('task-a', 90)]]);
        const fetch = deferred<Clock | undefined>();
        reconcile.mockImplementationOnce(() => fetch.promise);
        await show('visible');
        await act(() => result.current.commit(0, { stop: true }));
        await act(() => {
            fetch.resolve(paused('task-a', 90));
            return Promise.resolve();
        });
        expect(setClock.mock.calls).toEqual([[paused('task-a', 90)], [paused('task-a', 90)]]);
        expect(result.current.session).toEqual(done);
    });

    it('stays paused without a write when the hidden tab becomes visible', async () => {
        const { result, setClock, reconcile } = await stoppedByDone();
        await show('hidden');
        advance(120_000);
        await show('visible');
        expect(setClock.mock.calls).toEqual([[paused('task-a', 59)]]);
        expect(reconcile).not.toHaveBeenCalled();
        expect(result.current.session).toEqual(done);
    });

    it('stays paused on pagehide', async () => {
        const { result, setClock } = await stoppedByDone();
        pageHide();
        expect(setClock.mock.calls).toEqual([[paused('task-a', 59)]]);
        expect(result.current.session).toEqual(done);
    });

    it('stays paused on unmount without a write', async () => {
        const { setClock, unmount } = await stoppedByDone();
        unmount();
        advance(0);
        expect(setClock.mock.calls).toEqual([[paused('task-a', 59)]]);
    });
});

describe('useTimerSession across tabs', () => {
    const CHANNEL = 'dojo-reader-timer';
    const nobody = { kind: 'attached', pausedBy: 'nobody' };
    const handedOff = { kind: 'handed-off' };
    let otherTab: BroadcastChannel;
    let heard: { taskId: string; tabId: string; at: number }[];
    /** Waits for BroadcastChannel to deliver pending messages. */
    const deliver = () => act(() => new Promise<void>((resolve) => setImmediate(resolve)));
    /** By default the other tab claims this task one millisecond later. */
    const opensElsewhere = async (taskId: string, at = Date.now() + 1, tabId = 'other-tab') => {
        otherTab.postMessage({ taskId, tabId, at });
        await deliver();
    };

    beforeEach(() => {
        heard = [];
        otherTab = new BroadcastChannel(CHANNEL);
        otherTab.onmessage = (e: MessageEvent<{ taskId: string; tabId: string; at: number }>) =>
            heard.push(e.data);
    });

    afterEach(() => {
        otherTab.close();
    });

    it('broadcasts the task and a distinct tab ID when the session opens', async () => {
        mount(running('task-a', 10, secondsAgo(30)));
        await deliver();
        expect(heard.map((m) => m.taskId)).toEqual(['task-a']);
        expect(heard[0].tabId).toMatch(/^[a-z0-9]+$/);
        expect(heard[0].tabId).not.toBe('other-tab');
    });

    it('stops updating the clock when another tab opens the same task', async () => {
        const { result, setClock, unmount } = mount(running('task-a', 10, secondsAgo(30)));
        await deliver();
        expect(result.current.session).toEqual(nobody);
        await opensElsewhere('task-a');
        expect(result.current.session).toEqual(handedOff);
        await show('hidden');
        advance(120_000);
        await show('visible');
        pageHide();
        unmount();
        advance(0);
        expect(setClock).not.toHaveBeenCalled();
    });

    it('keeps the session if the other tab claimed it earlier', async () => {
        const { result } = mount(running('task-a', 10, secondsAgo(30)));
        await deliver();
        await opensElsewhere('task-a', Date.now() - 1);
        expect(result.current.session).toEqual(nobody);
    });

    it('breaks ties between simultaneous claims by tab ID', async () => {
        const { result } = mount(running('task-a', 10, secondsAgo(30)));
        await deliver();
        const own = heard[0];
        await opensElsewhere('task-a', own.at, '!' + own.tabId);
        expect(result.current.session).toEqual(nobody);
        await opensElsewhere('task-a', own.at, '~' + own.tabId);
        expect(result.current.session).toEqual(handedOff);
    });

    it('ignores a tab that opens another task', async () => {
        const { result } = mount(running('task-a', 10, secondsAgo(30)));
        await opensElsewhere('task-b');
        expect(result.current.session).toEqual(nobody);
    });

    it('skips a restart if another tab takes over after Done', async () => {
        const { result, setClock } = mount(running('task-a', 479, NOW));
        await act(() => result.current.commit(7, { stop: true }));
        await opensElsewhere('task-a');
        expect(result.current.session).toEqual(handedOff);
        await act(() => result.current.reopen());
        expect(setClock.mock.calls).toEqual([[paused('task-a', 59)]]);
    });

    it('lets Done stop the clock without taking the session back', async () => {
        const { result, setClock } = mount(running('task-a', 479, NOW));
        await opensElsewhere('task-a');
        await act(() => result.current.commit(7, { stop: true }));
        expect(setClock.mock.calls).toEqual([[paused('task-a', 59)]]);
        expect(result.current.session).toEqual(handedOff);
    });

    it('reclaims the running clock and notifies the other tab without a server write', async () => {
        const { result, setClock } = mount(running('task-a', 10, secondsAgo(30)));
        await opensElsewhere('task-a');
        await act(() => result.current.takeOver());
        expect(result.current.session).toEqual(nobody);
        expect(setClock).not.toHaveBeenCalled();
        await deliver();
        expect(heard).toHaveLength(2);
        expect(heard[1]).toEqual({ taskId: 'task-a', tabId: heard[0].tabId, at: NOW + 2 });
    });

    it('reloads and resumes a clock paused by the other tab', async () => {
        const { result, setClock, server } = mount(running('task-a', 10, secondsAgo(30)));
        await opensElsewhere('task-a');
        server(paused('task-a', 100));
        advance(5_000);
        await act(() => result.current.takeOver());
        expect(setClock.mock.calls).toEqual([[running('task-a', 100, NOW + 5_000)]]);
        expect(result.current.session).toEqual(nobody);
    });

    it('uses the local clock to reclaim the session if the server read fails', async () => {
        const { result, setClock, reconcile } = mount(running('task-a', 10, secondsAgo(30)));
        await opensElsewhere('task-a');
        reconcile.mockResolvedValueOnce(undefined);
        await act(() => result.current.takeOver());
        expect(result.current.session).toEqual(nobody);
        expect(setClock).not.toHaveBeenCalled();
    });

    it('yields the session again if the other tab reclaims it', async () => {
        const { result } = mount(running('task-a', 10, secondsAgo(30)));
        await opensElsewhere('task-a');
        await act(() => result.current.takeOver());
        await opensElsewhere('task-a', NOW + 10);
        expect(result.current.session).toEqual(handedOff);
    });

    it('switches the clock to this task at zero and notifies other tabs', async () => {
        const { result, setClock } = mount(paused('task-b', 1_400));
        await deliver();
        expect(result.current.foreign()).toEqual({ taskId: 'task-b', minutes: 23 });
        await act(() => result.current.switchHere('task-b'));
        expect(setClock.mock.calls).toEqual([[running('task-a', 0, NOW)]]);
        expect(result.current.session).toEqual(nobody);
        expect(result.current.foreign()).toBeUndefined();
        await deliver();
        expect(heard).toHaveLength(2);
        expect(heard[1]).toEqual({ taskId: 'task-a', tabId: heard[0].tabId, at: NOW + 1 });
    });

    it('writes nothing for a switch when the clock is already on the task', async () => {
        const { result, setClock } = mount(running('task-a', 10, secondsAgo(30)));
        await act(() => result.current.switchHere('task-b'));
        expect(setClock).not.toHaveBeenCalled();
    });

    it('clears the handoff when the Reader changes tasks and returns', async () => {
        const { result, rerender } = mount(running('task-a', 10, secondsAgo(30)));
        await deliver();
        await opensElsewhere('task-a');
        expect(result.current.session).toEqual(handedOff);
        rerender({ taskId: 'task-b', enabled: true });
        rerender({ taskId: 'task-a', enabled: true });
        await deliver();
        expect(result.current.session).toEqual(nobody);
        expect(heard.map((m) => m.taskId)).toEqual(['task-a', 'task-b', 'task-a']);
    });

    it('timestamps a takeover after the latest known claim', async () => {
        const { result } = mount(running('task-a', 10, secondsAgo(30)));
        await deliver();
        await opensElsewhere('task-a', NOW + 5000);
        expect(result.current.session).toEqual(handedOff);
        await act(() => result.current.takeOver());
        await deliver();
        expect(heard.at(-1)?.at).toBe(NOW + 5001);
        expect(result.current.session).toEqual(nobody);
    });

    it('skips a queued switch after leaving the task', async () => {
        const { result, setClock, rerender } = mount(running('task-b', 1380, NOW));
        const queued = result.current.switchHere;
        rerender({ taskId: 'task-c', enabled: true });
        await act(() => queued('task-b'));
        expect(setClock).not.toHaveBeenCalled();
    });

    it('skips queued switches and restarts after pagehide', async () => {
        const { result, setClock } = mount(running('task-b', 1380, NOW));
        pageHide();
        await act(() => result.current.switchHere('task-b'));
        await act(() => result.current.reopen());
        expect(setClock).not.toHaveBeenCalled();
    });

    it('skips a queued switch if the clock has moved to a third task', async () => {
        const { result, setClock, member } = mount(running('task-b', 1380, NOW));
        member(running('task-c', 0, NOW));
        await act(() => result.current.switchHere('task-b'));
        expect(setClock).not.toHaveBeenCalled();
        expect(result.current.session).toEqual({ kind: 'foreign' });
    });

    it('skips a queued switch after the Reader unmounts', async () => {
        const { result, setClock, unmount } = mount(paused('task-b', 1_400));
        unmount();
        await act(() => result.current.switchHere('task-b'));
        expect(setClock).not.toHaveBeenCalled();
    });
});
