import { AuthStatus } from '@/auth/Auth';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useUserPending } from './useJanuaryUser';

const mocks = vi.hoisted(() => ({ auth: { status: 'Loading' } }));

vi.mock('@/auth/Auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useAuth: () => mocks.auth,
}));

describe('useUserPending', () => {
    it('waits while a signed-in visitor is still loading', () => {
        mocks.auth = { status: AuthStatus.Loading };
        expect(renderHook(() => useUserPending(true)).result.current).toBe(true);
    });

    it('never waits for a visitor without a session', () => {
        mocks.auth = { status: AuthStatus.Loading };
        expect(renderHook(() => useUserPending(false)).result.current).toBe(false);
        expect(renderHook(() => useUserPending(undefined)).result.current).toBe(false);
    });

    it('stops waiting once the sign-in check is done', () => {
        mocks.auth = { status: AuthStatus.Authenticated };
        expect(renderHook(() => useUserPending(true)).result.current).toBe(false);
        mocks.auth = { status: AuthStatus.Unauthenticated };
        expect(renderHook(() => useUserPending(true)).result.current).toBe(false);
    });
});
