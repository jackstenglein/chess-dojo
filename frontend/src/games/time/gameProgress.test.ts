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
    syncPlayedGame,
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

describe('syncPlayedGame', () => {
    const played = { date: '2026-12-20', minutes: 180, notes: 'Ann vs Bob' };
    const automatic = { date: '2026-12-20', minutes: '180', notes: 'Ann vs Bob' };
    const sync = (game: typeof played | undefined = played, since?: string) =>
        syncPlayedGame(gameApi, { gameId: 'game1', game, since });
    const remove = () => syncPlayedGame(gameApi, { gameId: 'game1', since: played.date });
    const logged = async (values: Partial<TimelineEntry> = {}, headers: object = automatic) =>
        entry({
            id: '2026-12-20_a',
            requirementId: CLASSICAL_GAMES_TASK_ID,
            date: '2026-12-20T12:00',
            createdAt: '2026-12-21T09:00',
            previousCount: 3,
            newCount: 4,
            minutesSpent: 180,
            totalMinutesSpent: 500,
            notes: 'Ann vs Bob',
            gameInfo: { id: await getGameMarker('game1'), headers } as TimelineEntry['gameInfo'],
            ...values,
        });
    const update = () =>
        api.updateUserTimeline.mock.calls[0][0] as {
            progress: unknown;
            updated: TimelineEntry[];
            deleted: TimelineEntry[];
        };

    beforeEach(() => {
        progress = {
            [CLASSICAL_GAMES_TASK_ID]: { counts: { [COHORT]: 5 }, minutesSpent: { [COHORT]: 500 } },
        };
    });

    it('adds one game on its date', async () => {
        expect(await sync()).toBe('logged');
        const request = api.updateUserProgress.mock.calls[0][0] as unknown as { date: DateTime };
        expect(request).toMatchObject({
            requirementId: CLASSICAL_GAMES_TASK_ID,
            previousCount: 5,
            newCount: 6,
            incrementalMinutesSpent: 180,
            notes: 'Ann vs Bob',
        });
        expect(request.date.toISODate()).toBe('2026-12-20');
        expect(update().updated[0].gameInfo?.headers).toEqual(automatic);
    });

    it('changes nothing if the entry is up to date', async () => {
        entries = [await logged()];
        expect(await sync()).toBeUndefined();
        expect(api.updateUserProgress).not.toHaveBeenCalled();
        expect(api.updateUserTimeline).not.toHaveBeenCalled();
    });

    it('updates the time and date of its entry', async () => {
        entries = [await logged()];
        await sync({ ...played, date: '2026-12-22', minutes: 95 });
        expect(api.updateUserProgress).not.toHaveBeenCalled();
        const { progress, updated } = update();
        expect(progress).toEqual({ counts: { [COHORT]: 5 }, minutesSpent: { [COHORT]: 415 } });
        expect(updated).toHaveLength(1);
        expect(updated[0]).toMatchObject({ minutesSpent: 95, totalMinutesSpent: 415, newCount: 4 });
        expect(DateTime.fromISO(updated[0].date ?? '').toISODate()).toBe('2026-12-22');
    });

    it('keeps the time the user edited', async () => {
        entries = [await logged({ minutesSpent: 200 })];
        await sync({ ...played, minutes: 95 });
        expect(api.updateUserTimeline).not.toHaveBeenCalled();
    });

    it('takes a game logged by hand that day to be this one, and never deletes it', async () => {
        const byHand = await logged({ gameInfo: undefined });
        entries = [byHand];
        expect(await sync()).toBeUndefined();
        expect(api.updateUserProgress).not.toHaveBeenCalled();
        const [marked] = update().updated;
        expect(marked).toMatchObject({
            minutesSpent: 180,
            gameInfo: { headers: { byHand: 'true' } },
        });

        api.updateUserTimeline.mockClear();
        entries = [marked];
        await remove();
        expect(update()).toMatchObject({ deleted: [], updated: [{ gameInfo: undefined }] });
    });

    it('adds a second game on the same day', async () => {
        entries = [await logged({ gameInfo: { id: 'other', headers: {} } })];
        expect(await sync()).toBe('logged');
    });

    it('removes the entry, and its game from later entries', async () => {
        const own = await logged();
        const later = entry({
            ...own,
            id: '2026-12-24_b',
            createdAt: '2026-12-24T09:00',
            previousCount: 4,
            newCount: 5,
            gameInfo: undefined,
        });
        entries = [later, own];
        await remove();
        expect(update()).toMatchObject({
            progress: { counts: { [COHORT]: 4 }, minutesSpent: { [COHORT]: 320 } },
            updated: [{ id: later.id, previousCount: 3, newCount: 4 }],
            deleted: [{ id: own.id }],
        });
    });

    it('looks as far back as the game was ever logged', async () => {
        const page = [entry({ id: '2025-06-01_a' })];
        const old = await logged(
            { id: '2024-12-20_a', date: '2024-12-20T12:00' },
            {
                ...automatic,
                date: '2024-12-20',
            },
        );
        const list = api.listUserTimeline as unknown as ReturnType<typeof vi.fn>;
        list.mockResolvedValueOnce({ entries: page, lastEvaluatedKey: 'next' });
        list.mockResolvedValueOnce({ entries: [old], lastEvaluatedKey: '' });
        await sync(played, '2024-12-20');
        expect(api.updateUserProgress).not.toHaveBeenCalled();
        expect(update().updated).toHaveLength(1);
    });

    it('still counts as logged if marking the entry fails', async () => {
        api.updateUserTimeline.mockRejectedValueOnce(new Error('offline'));
        expect(await sync()).toBe('logged');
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
