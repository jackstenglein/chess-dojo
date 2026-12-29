import { Chess } from '@jackstenglein/chess';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { claimUnsavedTime, takeCarriedTime } from './annotationTimeStore';
import { useSaveReminder } from './useSaveReminder';

const state = vi.hoisted((): { user?: { username: string }; chess?: Chess } => ({}));
vi.mock('@/auth/Auth', () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock('@/board/pgn/PgnBoard', () => ({ useChess: () => ({ chess: state.chess }) }));
vi.mock('@/board/pgn/explorer/player/RepertoireSpyPlayContext', () => ({
    useRepertoireSpyPlay: () => ({ isPlaying: false }),
}));
vi.mock('@/hooks/useIsInMyGames', () => ({ useIsInMyGames: () => false }));
vi.mock('./gameProgress', () => ({ getGameNotes: () => '' }));
vi.mock('@/components/timer/TimerContext', async () => {
    const { createContext } = await import('react');
    return { TimerContext: createContext(null) };
});

function work(seconds: number) {
    for (let i = 0; i < seconds / 5; i++) {
        act(() => {
            vi.advanceTimersByTime(5_000);
            window.dispatchEvent(new Event('pointermove'));
        });
    }
}

beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    state.user = { username: 'me' };
    state.chess = new Chess({ pgn: '1. e4 e5 *' });
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

it('reminds once, after a minute of work, and hands the time to the saved game', () => {
    const { result } = renderHook(() => useSaveReminder());
    work(50);
    expect(result.current.showReminder).toBe(false);
    work(20);
    expect(result.current.showReminder).toBe(true);
    act(() => result.current.closeReminder());
    work(120);
    expect(result.current.showReminder).toBe(false);

    claimUnsavedTime({ username: 'me', gameId: 'g', notes: '' }, true);
    expect(takeCarriedTime('g').ms).toBeGreaterThan(180_000);
});

it.each([
    ['the board is empty', () => (state.chess = new Chess())],
    ['nobody is signed in', () => (state.user = undefined)],
])('does not remind if %s', (_, prepare) => {
    prepare();
    const { result } = renderHook(() => useSaveReminder());
    work(120);
    expect(result.current.showReminder).toBe(false);
});
