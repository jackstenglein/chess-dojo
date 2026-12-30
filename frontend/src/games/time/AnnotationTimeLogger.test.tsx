import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AnnotationTimeLogger } from './AnnotationTimeLogger';
import {
    addAnnotationTime,
    ANNOTATION_VISIT_END_EVENT,
    listAnnotationTimes,
} from './annotationTimeStore';

const { logAnnotationTime } = vi.hoisted(() => ({ logAnnotationTime: vi.fn() }));
vi.mock('./gameProgress', () => ({ logAnnotationTime }));
vi.mock('@/api/Api', () => ({ useApi: () => ({}) }));
vi.mock('@/auth/Auth', () => ({ useAuth: () => ({ user: { username: 'me' } }) }));
vi.mock('@/analytics/events', () => ({ EventType: {}, trackEvent: vi.fn() }));
vi.mock('@/logging/logger', () => ({ logger: { error: vi.fn() } }));

const add = (minutes: number, username = 'me') =>
    addAnnotationTime({ username, gameId: 'g', notes: '', ms: minutes * 60_000 });
const endVisit = () =>
    act(async () => {
        window.dispatchEvent(new Event(ANNOTATION_VISIT_END_EVENT));
        await Promise.resolve();
    });

let minutes: number[];
beforeEach(() => {
    localStorage.clear();
    minutes = [];
    logAnnotationTime
        .mockReset()
        .mockImplementation(({ takeMinutes }: { takeMinutes: () => number }) => {
            minutes.push(takeMinutes());
            return Promise.resolve();
        });
});
afterEach(cleanup);

it('logs time left over from before when the site opens', async () => {
    add(3);
    add(3, 'you');
    render(<AnnotationTimeLogger />);
    await vi.waitFor(() => expect(minutes).toEqual([3]));
    expect(listAnnotationTimes('you', 3)).toHaveLength(1);
});

it('logs when a visit ends, once', async () => {
    render(<AnnotationTimeLogger />);
    add(2);
    await endVisit();
    await endVisit();
    await vi.waitFor(() => expect(minutes).toEqual([2]));
});

it('keeps the minutes if logging fails', async () => {
    logAnnotationTime.mockImplementationOnce(({ takeMinutes }: { takeMinutes: () => number }) => {
        takeMinutes();
        return Promise.reject(new Error('offline'));
    });
    render(<AnnotationTimeLogger />);
    add(2);
    await endVisit();
    await vi.waitFor(() => expect(logAnnotationTime).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(listAnnotationTimes('me', 2)).toHaveLength(1));
});
