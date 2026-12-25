import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useWhatsNew, WHATS_NEW_READ_IDS_KEY } from './useWhatsNew';

const now = Date.now();
const cards = [1, 2, 3].map((n) => ({
    type: 'WHATS_NEW',
    id: `${n}`,
    title: `Card ${n}`,
    description: '',
    link: '/',
    active: true,
    createdAt: new Date(now - n * 60_000).toISOString(),
    updatedAt: new Date(now).toISOString(),
}));
const user = { username: 'test' };

vi.mock('@/api/whatsNewApi', () => ({
    listWhatsNewCards: () => Promise.resolve({ data: { cards } }),
    trackWhatsNew: vi.fn(),
}));
vi.mock('@/auth/Auth', () => ({ useAuth: () => ({ user }) }));

beforeEach(() => localStorage.clear());

it('marks one card read everywhere, then the rest', async () => {
    const list = renderHook(() => useWhatsNew());
    const badge = renderHook(() => useWhatsNew());
    await waitFor(() => expect(badge.result.current.unreadCount).toBe(3));

    act(() => list.result.current.markSeen('1'));
    expect(cards.map((c) => list.result.current.isUnread(c as never))).toEqual([false, true, true]);
    expect(badge.result.current.unreadCount).toBe(2);
    expect(localStorage.getItem(WHATS_NEW_READ_IDS_KEY)).toBe('["1"]');

    act(() => list.result.current.markAllSeen());
    expect(badge.result.current.unreadCount).toBe(0);
    expect(localStorage.getItem(WHATS_NEW_READ_IDS_KEY)).toBe('[]');
});
