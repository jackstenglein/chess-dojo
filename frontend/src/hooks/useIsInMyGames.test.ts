import { Game } from '@/database/game';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useIsInMyGames } from './useIsInMyGames';

const api = vi.hoisted(() => ({ listBreadcrumbs: vi.fn() }));
vi.mock('@/api/Api', () => ({ useApi: () => api }));

const inFolders = (...directories: string[]) => ({ owner: 'me', directories }) as unknown as Game;
const check = (game: Game, enabled = true) => renderHook(() => useIsInMyGames(game, enabled));

beforeEach(() => {
    // home > mygames > events > round1, and home > other
    api.listBreadcrumbs.mockReset().mockImplementation(({ id }: { id: string }) => {
        const paths: Record<string, string[]> = {
            events: ['home', 'mygames', 'events'],
            round1: ['home', 'mygames', 'events', 'round1'],
            other: ['home', 'other'],
        };
        return Promise.resolve({
            data: Object.fromEntries(paths[id].map((p) => [`me/${p}`, { name: p }])),
        });
    });
});
afterEach(cleanup);

it('finds games directly in My Games', () => {
    expect(check(inFolders('me/mygames')).result.current).toBe(true);
    expect(api.listBreadcrumbs).not.toHaveBeenCalled();
});

it.each(['events', 'round1'])('finds games in subfolders of any depth (%s)', async (folder) => {
    const { result } = check(inFolders(`me/${folder}`));
    await waitFor(() => expect(result.current).toBe(true));
});

it('leaves out other folders', async () => {
    const { result } = check(inFolders('me/other', 'me/home', 'you/events'));
    await waitFor(() => expect(api.listBreadcrumbs).toHaveBeenCalledOnce());
    await Promise.resolve();
    expect(result.current).toBe(false);
});
