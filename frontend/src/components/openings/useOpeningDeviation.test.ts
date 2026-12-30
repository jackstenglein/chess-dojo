import { Game } from '@/database/game';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useOpeningDeviation } from './useOpeningDeviation';

const { api, auth } = vi.hoisted(() => ({
    api: { listOpenings: vi.fn(), getOpening: vi.fn() },
    auth: { user: { username: 'me' } },
}));

vi.mock('@/api/Api', () => ({ useApi: () => api }));
vi.mock('@/auth/Auth', () => ({ useAuth: () => auth }));

const repertoire = {
    owner: 'me',
    id: 'rep',
    color: 'black',
    active: true,
    updatedAt: '2026-12-01',
    pgn: '1. e4 c5 *',
};

function makeGame(fields: Partial<Game>) {
    return { cohort: 'c', id: 'g', pgn: '1. e4 e5 *', orientation: 'black', ...fields } as Game;
}

beforeEach(() => {
    vi.clearAllMocks();
    api.listOpenings.mockResolvedValue({ data: { repertoires: [repertoire] } });
    api.getOpening.mockResolvedValue({ data: { repertoire } });
});

it("compares the member's own game with the repertoire for the side they played", async () => {
    const game = makeGame({ owner: 'me' });
    const { result } = renderHook(() => useOpeningDeviation(game));
    await waitFor(() => expect(result.current.deviation?.san).toBe('e5'));
    expect(api.listOpenings).toHaveBeenCalledWith('black');
});

it("never compares someone else's game", () => {
    const game = makeGame({ owner: 'someone-else' });
    const { result } = renderHook(() => useOpeningDeviation(game));
    expect(api.listOpenings).not.toHaveBeenCalled();
    expect(result.current.deviation).toBeNull();
    expect(result.current.color).toBeNull();
});
