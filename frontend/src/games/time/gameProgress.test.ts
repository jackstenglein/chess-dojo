import {
    ANNOTATE_GAMES_TASK_ID,
    CLASSICAL_GAMES_TASK_ID,
} from '@/components/profile/trainingPlan/suggestedTasks';
import { GameResult } from '@/database/game';
import { TimelineEntry } from '@/database/timeline';
import { DateTime } from 'luxon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    GameProgressApi,
    getGameDate,
    getGameMarker,
    getGameNotes,
    logAnnotationTime,
    logPlayedGame,
} from './gameProgress';

vi.mock('@/api/gameApi', async () => {
    const { DateTime } = await import('luxon');
    return {
        parsePgnDate: (date: string) => {
            const parsed = DateTime.fromISO(date.replaceAll('.', '-'));
            return parsed.isValid ? parsed : null;
        },
        stripTagValue: (value: string) => (value === '?' ? '' : value),
    };
});

const COHORT = '1500-1600';
const headers = {
    White: 'Ann',
    Black: 'Bob',
    Date: '2026.12.20',
    Site: '',
    Result: GameResult.White,
};
const game = { id: 'game1', unlisted: false, headers };

let entries: TimelineEntry[];
let progress: Record<string, unknown>;
const api = {
    getUser: vi.fn(() =>
        Promise.resolve({ data: { username: 'me', dojoCohort: COHORT, progress } }),
    ),
    getRequirement: vi.fn((id: string) =>
        Promise.resolve({
            data: { id, numberOfCohorts: 12, counts: { [COHORT]: 50 }, startCount: 0 },
        }),
    ),
    listUserTimeline: vi.fn(() => Promise.resolve({ entries, lastEvaluatedKey: '' })),
    updateUserProgress: vi.fn((request: { requirementId: string }) =>
        Promise.resolve({
            data: {
                user: { progress: { [request.requirementId]: { saved: true } } },
                timelineEntry: { id: 'new' },
            },
        }),
    ),
    updateUserTimeline: vi.fn((_: unknown) => Promise.resolve({})),
};
const gameApi = api as unknown as GameProgressApi;

const entry = (values: Partial<TimelineEntry>) =>
    ({
        cohort: COHORT,
        previousCount: 0,
        newCount: 0,
        minutesSpent: 0,
        ...values,
    }) as TimelineEntry;

beforeEach(() => {
    vi.clearAllMocks();
    entries = [];
    progress = {};
});

describe('logAnnotationTime', () => {
    const at = DateTime.fromISO('2026-12-29T15:00').toMillis();
    const log = (minutes = 7) =>
        logAnnotationTime({
            api: gameApi,
            gameId: 'game1',
            notes: 'Ann vs Bob',
            at,
            takeMinutes: () => minutes,
        });

    it('creates an entry marked with the game, without changing the count', async () => {
        progress = { [ANNOTATE_GAMES_TASK_ID]: { counts: { [COHORT]: 4 }, minutesSpent: {} } };
        await log();
        expect(api.updateUserProgress).toHaveBeenCalledWith(
            expect.objectContaining({
                requirementId: ANNOTATE_GAMES_TASK_ID,
                previousCount: 4,
                newCount: 4,
                incrementalMinutesSpent: 7,
                notes: 'Ann vs Bob',
            }),
        );
        expect(api.updateUserTimeline).toHaveBeenCalledWith({
            requirementId: ANNOTATE_GAMES_TASK_ID,
            progress: { saved: true },
            updated: [{ id: 'new', gameInfo: { id: await getGameMarker('game1'), headers: {} } }],
            deleted: [],
        });
    });

    it('extends the entry of the same game and day, keeping its comments', async () => {
        const gameInfo = { id: await getGameMarker('game1'), headers: {} };
        const comments = [{ id: 'c' }] as TimelineEntry['comments'];
        const today = entry({
            id: '2026-12-29_a',
            requirementId: ANNOTATE_GAMES_TASK_ID,
            date: '2026-12-29T09:00',
            minutesSpent: 10,
            gameInfo,
            comments,
        });
        entries = [today];
        progress = {
            [ANNOTATE_GAMES_TASK_ID]: { counts: { [COHORT]: 4 }, minutesSpent: { [COHORT]: 100 } },
        };
        await log();
        expect(api.updateUserProgress).not.toHaveBeenCalled();
        expect(api.updateUserTimeline).toHaveBeenCalledWith({
            requirementId: ANNOTATE_GAMES_TASK_ID,
            progress: { counts: { [COHORT]: 4 }, minutesSpent: { [COHORT]: 107 } },
            updated: [{ ...today, minutesSpent: 17, totalMinutesSpent: 107 }],
            deleted: [],
        });
    });

    it('does not extend entries of other days, other games or by hand', async () => {
        const gameInfo = { id: await getGameMarker('game1'), headers: {} };
        const base = { requirementId: ANNOTATE_GAMES_TASK_ID, date: '2026-12-29T09:00' };
        entries = [
            entry({ ...base, id: '2026-12-29_a' }),
            entry({ ...base, id: '2026-12-29_b', gameInfo: { id: 'other', headers: {} } }),
            entry({ ...base, id: '2026-12-28_c', date: '2026-12-28T09:00', gameInfo }),
        ];
        progress = { [ANNOTATE_GAMES_TASK_ID]: { counts: {}, minutesSpent: {} } };
        await log();
        expect(api.updateUserProgress).toHaveBeenCalledOnce();
    });

    it('sends nothing if another tab took the minutes', async () => {
        await log(0);
        expect(api.updateUserProgress).not.toHaveBeenCalled();
        expect(api.updateUserTimeline).not.toHaveBeenCalled();
    });
});

describe('logPlayedGame', () => {
    const date = DateTime.fromISO('2026-12-20');
    const log = (force?: boolean) =>
        logPlayedGame({ api: gameApi, game, date, minutes: 95, force });

    it('adds one game on its date', async () => {
        progress = { [CLASSICAL_GAMES_TASK_ID]: { counts: { [COHORT]: 3 }, minutesSpent: {} } };
        expect(await log()).toBe('logged');
        const request = api.updateUserProgress.mock.calls[0][0] as unknown as {
            date: DateTime;
        };
        expect(request).toMatchObject({
            requirementId: CLASSICAL_GAMES_TASK_ID,
            previousCount: 3,
            newCount: 4,
            incrementalMinutesSpent: 95,
            notes: 'Ann vs Bob',
        });
        expect(request.date.toISODate()).toBe('2026-12-20');
    });

    it('does not log the same game twice', async () => {
        entries = [
            entry({
                id: '2026-12-20_a',
                requirementId: CLASSICAL_GAMES_TASK_ID,
                date: '2026-12-20T12:00',
                gameInfo: { id: await getGameMarker('game1'), headers: {} },
            }),
        ];
        expect(await log(true)).toBe('alreadyLogged');
        expect(api.updateUserProgress).not.toHaveBeenCalled();
    });

    it('asks first if a game was logged by hand that day', async () => {
        entries = [
            entry({
                id: '2026-12-20_a',
                requirementId: CLASSICAL_GAMES_TASK_ID,
                date: '2026-12-20T18:00',
                newCount: 1,
            }),
        ];
        expect(await log()).toBe('maybeLogged');
        expect(api.updateUserProgress).not.toHaveBeenCalled();
        expect(await log(true)).toBe('logged');
    });

    it('still counts as logged if marking the entry fails', async () => {
        api.updateUserTimeline.mockRejectedValueOnce(new Error('offline'));
        expect(await log()).toBe('logged');
    });
});

it('getGameDate rejects missing, partial and future dates', () => {
    const now = DateTime.fromISO('2026-12-29T10:00');
    expect(getGameDate('2026.12.29', now)?.toISODate()).toBe('2026-12-29');
    for (const date of [undefined, '', '2026.??.??', '????.??.??', '2026.12.30']) {
        expect(getGameDate(date, now)).toBeNull();
    }
});

it('getGameNotes leaves out unpublished and unnamed games', () => {
    expect(getGameNotes(game)).toBe('Ann vs Bob');
    expect(getGameNotes({ ...game, unlisted: true })).toBe('');
    expect(getGameNotes({ ...game, headers: { ...headers, Black: '?' } })).toBe('');
});
