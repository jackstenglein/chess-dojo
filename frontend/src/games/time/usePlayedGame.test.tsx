import { Game } from '@/database/game';
import { Chess } from '@jackstenglein/chess';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { finishPlayedGame, listPendingGames } from './playedGameStore';
import { usePlayedGame } from './usePlayedGame';

const game = {
    id: 'g',
    owner: 'me',
    createdAt: '2026-12-30T10:00:00Z',
    unlisted: true,
    headers: {},
} as Game;
const load = (headers: string, moves = '1. e4 e5 *') =>
    new Chess({ pgn: `${headers}\n\n${moves}` });
const DATED = '[Date "2026.12.20"]\n[TimeControl "5400+30"]';

const pending = () => listPendingGames('me')[0];
const start = (chess: Chess, g = game, enabled = true) =>
    renderHook(() => usePlayedGame(g, chess, enabled));

beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 11, 30, 12) });
    localStorage.clear();
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

it('logs a dated game with both players using their time', () => {
    start(load(DATED));
    expect(pending().game).toEqual({ date: '2026-12-20', minutes: 180, notes: '' });
});

it('logs the game once it gets a date', () => {
    const chess = load('[White "Ann"]');
    start(chess);
    expect(pending()).toBeUndefined();
    chess.setHeader('Date', '2026.12.21');
    vi.advanceTimersByTime(1000);
    expect(pending().game).toMatchObject({ date: '2026-12-21', minutes: 0 });
});

it('uses the clock times when the user leaves', () => {
    const chess = load(DATED);
    const { unmount } = start(chess);
    finishPlayedGame(pending(), true);
    expect(pending()).toBeUndefined();
    const [white, black] = chess.history();
    chess.setCommand('clk', '1:00:00', white);
    chess.setCommand('clk', '0:40:00', black);
    vi.advanceTimersByTime(60_000);
    expect(pending()).toBeUndefined();
    unmount();
    expect(pending().game?.minutes).toBe(81);
});

it('removes the game once it is unlinked', () => {
    const chess = load(DATED);
    start(chess);
    finishPlayedGame(pending(), true);
    chess.setHeader('TrainingLog', 'annotate');
    vi.advanceTimersByTime(1000);
    expect(pending().game).toBeUndefined();
    expect(pending().since).toBe('2026-12-20');
});

it('does not log a game again that is already logged', () => {
    start(load(DATED)).unmount();
    finishPlayedGame(pending(), true);
    start(load(DATED)).unmount();
    expect(pending()).toBeUndefined();
});

it.each([
    ['is not in My Games', DATED, game, false],
    ['is unlinked', `${DATED}\n[TrainingLog "none"]`, game, true],
    ['is too short to be classical', '[Date "2026.12.20"]\n[TimeControl "600"]', game, true],
    ['is from before games were logged', DATED, { ...game, createdAt: '2026-12-01' }, true],
])('does not log a game that %s', (_, headers, g, enabled) => {
    start(load(headers), g, enabled).unmount();
    expect(pending()).toBeUndefined();
});

it('logs an old game that the user links', () => {
    start(load(`${DATED}\n[TrainingLog "classical,annotate"]`), {
        ...game,
        createdAt: '2026-12-01',
    });
    expect(pending().game?.minutes).toBe(180);
});
