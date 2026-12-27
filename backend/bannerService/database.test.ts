import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requireAdmin } from './database';

const mocks = vi.hoisted(() => ({ getUser: vi.fn() }));
vi.mock('../directoryService/database', () => ({ dynamo: {}, getUser: mocks.getUser }));

describe('requireAdmin', () => {
    beforeEach(() => mocks.getUser.mockReset());

    it.each([{ isAdmin: true }, { isAdmin: false, isJuniorAdmin: true }])(
        'allows %j',
        async (user) => {
            mocks.getUser.mockResolvedValue(user);
            await expect(requireAdmin('user')).resolves.toBeUndefined();
        },
    );

    it.each([{}, { isAdmin: false, isJuniorAdmin: false }, { isTournamentAdmin: true }])(
        'refuses %j',
        async (user) => {
            mocks.getUser.mockResolvedValue(user);
            await expect(requireAdmin('user')).rejects.toMatchObject({ statusCode: 403 });
        },
    );
});
