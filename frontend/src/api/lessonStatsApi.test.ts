import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LessonReport, lessonStatsEnabled, postLessonReport } from './lessonStatsApi';

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('./axiosService', () => ({ axiosService: { post } }));

const report: LessonReport = {
    id: '3f0f3c0e-9d1c-4b52-8a55-0d6f0f6a4b11',
    item: 'm1/0',
    turn: { path: '', wrong: [], answer: { move: 'e2e4', kind: 'right' } },
};

beforeEach(() => {
    post.mockReset().mockResolvedValue({ data: { recorded: true } });
});
afterEach(() => {
    vi.unstubAllEnvs();
});

it('posts only the report to the authenticated route and keeps it out of the logs', async () => {
    await postLessonReport({ type: 'MEMBER', id: 'a/b' }, report);
    expect(post).toHaveBeenCalledExactlyOnceWith('/courses/MEMBER/a%2Fb/lesson-stats', report, {
        functionName: 'postLessonReport',
        omitPayloadFromLogs: true,
    });
});

it('keeps the report request alive when the page unloads', async () => {
    await postLessonReport({ type: 'STUDY', id: 'c' }, report, { keepalive: true });
    expect(post).toHaveBeenCalledExactlyOnceWith(
        '/courses/STUDY/c/lesson-stats',
        report,
        expect.objectContaining({ adapter: 'fetch', fetchOptions: { keepalive: true } }),
    );
});

it.each([
    ['true', true],
    ['false', false],
    ['', false],
    [undefined, false],
])('reads the flag %s as %s', (value, enabled) => {
    vi.stubEnv('NEXT_PUBLIC_LESSON_STATS_ENABLED', value);
    expect(lessonStatsEnabled()).toBe(enabled);
});
