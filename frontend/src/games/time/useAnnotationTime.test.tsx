import { TimerContext } from '@/components/timer/TimerContext';
import { Game } from '@/database/game';
import { Chess } from '@jackstenglein/chess';
import { act, cleanup, renderHook } from '@testing-library/react';
import { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { listAnnotationTimes } from './annotationTimeStore';
import { useAnnotationTime } from './useAnnotationTime';

const state = vi.hoisted(() => ({ inMyGames: true, running: false }));
const user = vi.hoisted(() => ({ username: 'me' }));
vi.mock('@/auth/Auth', () => ({ useAuth: () => ({ user }) }));
vi.mock('@/components/timer/TimerContext', async () => {
    const { createContext } = await import('react');
    return { TimerContext: createContext(null) };
});
vi.mock('./gameProgress', () => ({ getGameNotes: () => '' }));

const game = { id: 'g', owner: 'me', createdAt: '2026-12-29' } as Game;
const unlinked = new Chess({ pgn: '[TrainingLog "classical"]\n\n1. e4 *' });

function start(g = game, chess?: Chess) {
    const wrapper = ({ children }: { children: ReactNode }) => (
        <TimerContext value={{ isRunning: state.running } as never}>{children}</TimerContext>
    );
    return renderHook(() => useAnnotationTime(g, chess, state.inMyGames), { wrapper });
}

/** Moves the mouse every 10 seconds for the given number of minutes. */
function work(minutes: number) {
    for (let i = 0; i < minutes * 6; i++) {
        act(() => {
            vi.advanceTimersByTime(10_000);
            window.dispatchEvent(new Event('pointermove'));
        });
    }
}

const loggedMs = () => listAnnotationTimes('me', 0).reduce((sum, [, time]) => sum + time.ms, 0);

beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 11, 29, 12) });
    localStorage.clear();
    state.inMyGames = true;
    state.running = false;
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

it('counts the whole visit once the game is annotated', () => {
    const { result, unmount } = start();
    work(2);
    expect(loggedMs()).toBe(0);
    result.current();
    work(1);
    unmount();
    expect(loggedMs()).toBe(180_000);
});

it('leaves out time spent idle or with the tab hidden', () => {
    const { result, unmount } = start();
    result.current();
    work(1);
    vi.advanceTimersByTime(20 * 60_000);
    work(1);
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(120_000);
    visibility.mockRestore();
    unmount();
    // The input that ends the idle gap starts counting again, so its 10 seconds are left out.
    expect(loggedMs()).toBe(110_000);
});

it.each([
    ['the game is not in My Games', () => (state.inMyGames = false), game, undefined],
    ['the game is not linked to the task', () => undefined, game, unlinked],
    ['the work timer is running', () => (state.running = true), game, undefined],
    ['someone else owns the game', () => undefined, { ...game, owner: 'you' }, undefined],
])('counts nothing if %s', (_, prepare, g, chess) => {
    prepare();
    const { result, unmount } = start(g, chess);
    result.current();
    work(2);
    unmount();
    expect(loggedMs()).toBe(0);
});
