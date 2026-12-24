import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { threeSlideYear, twoSlideYear } from './share/story.fixtures';
import { readWrappedCache, useWrappedStatus, writeWrappedCache } from './useWrappedStatus';

const getYearReview = vi.hoisted(() => vi.fn());

vi.mock('@/api/yearReviewApi', () => ({
    getYearReview: (...args: unknown[]): unknown => getYearReview(...args) as unknown,
}));

describe('wrapped status cache', () => {
    it('keeps ready for the session and none for one hour', () => {
        const storage = new Map<string, string>();
        const memory: Storage = {
            length: 0,
            clear: () => storage.clear(),
            getItem: (key) => storage.get(key) ?? null,
            key: () => null,
            removeItem: (key) => storage.delete(key),
            setItem: (key, value) => {
                storage.set(key, value);
            },
        };
        const now = Date.parse('2026-12-05T12:00:00Z');
        writeWrappedCache(memory, 'ada', '2026', 'ready', now);
        writeWrappedCache(memory, 'ada', '2025', 'none', now);
        expect(readWrappedCache(memory, 'ada', '2026', now + 24 * 60 * 60 * 1000)).toBe('ready');
        expect(readWrappedCache(memory, 'ada', '2025', now + 60 * 60 * 1000 - 1)).toBe('none');
        expect(readWrappedCache(memory, 'ada', '2025', now + 60 * 60 * 1000)).toBeNull();
        expect(readWrappedCache(memory, 'ada', '2024', now)).toBeNull();
        memory.setItem('dojo-wrapped:ada:bad', '{');
        expect(readWrappedCache(memory, 'ada', 'bad', now)).toBeNull();
    });
});

describe('useWrappedStatus', () => {
    beforeEach(() => {
        sessionStorage.clear();
        getYearReview.mockReset();
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2026, 11, 5, 12, 0, 0));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('becomes ready and then answers from the session cache', async () => {
        getYearReview.mockResolvedValue({ data: threeSlideYear });
        const first = renderHook(() => useWrappedStatus('ada', 2026));
        expect(first.result.current).toBe('pending');
        await waitFor(() => expect(first.result.current).toBe('ready'));
        expect(getYearReview).toHaveBeenCalledTimes(1);
        first.unmount();

        getYearReview.mockClear();
        const second = renderHook(() => useWrappedStatus('ada', 2026));
        await waitFor(() => expect(second.result.current).toBe('ready'));
        expect(getYearReview).not.toHaveBeenCalled();
    });

    it('caches a thin year as none for an hour, and a 404 the same way', async () => {
        getYearReview.mockResolvedValue({ data: twoSlideYear });
        const thin = renderHook(() => useWrappedStatus('ada', 2026));
        await waitFor(() => expect(thin.result.current).toBe('none'));
        thin.unmount();

        getYearReview.mockClear();
        const again = renderHook(() => useWrappedStatus('ada', 2026));
        await waitFor(() => expect(again.result.current).toBe('none'));
        expect(getYearReview).not.toHaveBeenCalled();
        again.unmount();

        vi.setSystemTime(new Date(2026, 11, 5, 13, 0, 0));
        getYearReview.mockRejectedValue({ isAxiosError: true, response: { status: 404 } });
        const missing = renderHook(() => useWrappedStatus('ada', 2026));
        await waitFor(() => expect(missing.result.current).toBe('none'));
        expect(getYearReview).toHaveBeenCalledTimes(1);
    });

    it('does not cache a failed request, and it is none without a member', async () => {
        getYearReview.mockRejectedValue({ isAxiosError: true, response: { status: 500 } });
        const failed = renderHook(() => useWrappedStatus('ada', 2026));
        await waitFor(() => expect(failed.result.current).toBe('none'));
        failed.unmount();
        expect(sessionStorage.length).toBe(0);

        getYearReview.mockClear();
        const retry = renderHook(() => useWrappedStatus('ada', 2026));
        await waitFor(() => expect(retry.result.current).toBe('none'));
        expect(getYearReview).toHaveBeenCalledTimes(1);

        const absent = renderHook(() => useWrappedStatus(undefined, 2026));
        expect(absent.result.current).toBe('none');
    });
});
