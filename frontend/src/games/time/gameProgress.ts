import { parsePgnDate, stripTagValue } from '@/api/gameApi';
import { RequirementApiContextType } from '@/api/requirementApi';
import { UserApiContextType } from '@/api/userApi';
import {
    ANNOTATE_GAMES_TASK_ID,
    CLASSICAL_GAMES_TASK_ID,
} from '@/components/profile/trainingPlan/suggestedTasks';
import { Game } from '@/database/game';
import { getCurrentCount, Requirement, RequirementProgress } from '@/database/requirement';
import { TimelineEntry } from '@/database/timeline';
import { ALL_COHORTS, User } from '@/database/user';
import { logger } from '@/logging/logger';
import { DateTime } from 'luxon';
import { PlayedGame, PlayedGameRecord } from './playedGameStore';

/** The API calls needed to log time on a game. */
export type GameProgressApi = Pick<
    UserApiContextType,
    'getUser' | 'listUserTimeline' | 'updateUserProgress' | 'updateUserTimeline'
> &
    Pick<RequirementApiContextType, 'getRequirement'>;

/**
 * Returns the id that marks a timeline entry as belonging to a game. The timeline is public,
 * and an unpublished game can be opened by anyone with its id, so the id itself is not used.
 * @param gameId The id of the game.
 */
export async function getGameMarker(gameId: string): Promise<string> {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(gameId));
    return Array.from(new Uint8Array(hash).slice(0, 16), (b) =>
        b.toString(16).padStart(2, '0'),
    ).join('');
}

/** Returns the players of a published game, or an empty string if the game is not published. */
export function getGameNotes(game: Pick<Game, 'unlisted' | 'headers'>): string {
    const white = stripTagValue(game.headers?.White ?? '');
    const black = stripTagValue(game.headers?.Black ?? '');
    return game.unlisted || !white || !black ? '' : `${white} vs ${black}`;
}

/**
 * Returns the date a game was played, or null if it is missing, incomplete or in the future.
 * @param pgnDate The value of the PGN Date tag.
 * @param now The current time.
 */
export function getGameDate(
    pgnDate: string | undefined,
    now: DateTime = DateTime.now(),
): DateTime | null {
    const date = /^\d{4}\.\d{2}\.\d{2}$/.test(pgnDate ?? '') ? parsePgnDate(pgnDate) : null;
    return date && date.startOf('day') <= now ? date : null;
}

/** Returns the user's timeline entries created on or after the given time. */
async function listEntriesSince(api: GameProgressApi, username: string, since: DateTime) {
    // Ids start with the entry's UTC date, newest first.
    const cutoff = since.toUTC().minus({ days: 1 }).toISODate() ?? '';
    const entries: TimelineEntry[] = [];
    let startKey: string | undefined;
    do {
        const page = await api.listUserTimeline(username, startKey);
        entries.push(...page.entries);
        startKey = page.lastEvaluatedKey;
    } while (startKey && (entries.at(-1)?.id ?? '') >= cutoff);
    return entries;
}

function isOnDay(entry: TimelineEntry, day: DateTime): boolean {
    return DateTime.fromISO(entry.date || entry.createdAt).hasSame(day, 'day');
}

/** Creates a timeline entry and marks it as belonging to the game, with the given values. */
async function createEntry(
    api: GameProgressApi,
    marker: string,
    request: Parameters<GameProgressApi['updateUserProgress']>[0],
    headers: Record<string, string> = {},
) {
    const { user, timelineEntry } = (await api.updateUserProgress(request)).data;
    try {
        await api.updateUserTimeline({
            requirementId: request.requirementId,
            progress: user.progress[request.requirementId],
            updated: [{ ...timelineEntry, gameInfo: { id: marker, headers } }],
            deleted: [],
        });
    } catch (err) {
        // The time is logged. Only the link to the game is missing.
        logger.error?.('Failed to mark the timeline entry with its game: ', err);
    }
}

/**
 * Logs time spent annotating a game. Each game has one timeline entry a day, which grows.
 * @param api The API to use.
 * @param gameId The id of the game.
 * @param notes The notes of a new entry.
 * @param at When the time was spent, in milliseconds since the epoch.
 * @param takeMinutes Returns the minutes to log. Called right before they are sent, so that
 * nothing is lost if the page closes before then.
 */
export async function logAnnotationTime({
    api,
    gameId,
    notes,
    at,
    takeMinutes,
}: {
    api: GameProgressApi;
    gameId: string;
    notes: string;
    at: number;
    takeMinutes: () => number;
}): Promise<void> {
    const day = DateTime.fromMillis(at);
    const marker = await getGameMarker(gameId);
    // Fetched again each time, because saving replaces all of the task's progress.
    const user = (await api.getUser()).data;
    const [requirement, entries] = await Promise.all([
        api.getRequirement(ANNOTATE_GAMES_TASK_ID).then((resp) => resp.data),
        listEntriesSince(api, user.username, day.startOf('day')),
    ]);

    const cohort = user.dojoCohort;
    const progress = user.progress[requirement.id];
    const entry = entries.find(
        (e) =>
            e.requirementId === requirement.id &&
            e.gameInfo?.id === marker &&
            e.cohort === cohort &&
            isOnDay(e, day),
    );

    const minutes = takeMinutes();
    if (minutes < 1) {
        return;
    }

    if (entry && progress) {
        const total = (progress.minutesSpent?.[cohort] ?? 0) + minutes;
        await api.updateUserTimeline({
            requirementId: requirement.id,
            progress: { ...progress, minutesSpent: { ...progress.minutesSpent, [cohort]: total } },
            updated: [
                { ...entry, minutesSpent: entry.minutesSpent + minutes, totalMinutesSpent: total },
            ],
            deleted: [],
        });
        return;
    }

    const count = getCurrentCount({ cohort, requirement, progress });
    await createEntry(api, marker, {
        cohort,
        requirementId: requirement.id,
        previousCount: count,
        newCount: count,
        incrementalMinutesSpent: minutes,
        date: day,
        notes,
    });
}

/** What was last saved automatically in a played game's entry. Values that differ were edited. */
type AutomaticValues = Partial<Record<'date' | 'minutes' | 'notes', string>>;

/** Marks a played game's entry as logged by hand, so that it is never changed or deleted. */
const BY_HAND = { byHand: 'true' };

/**
 * Makes the user's timeline match how the game should be logged as a played classical game. What
 * the user edited in the game's entry stays as it is. If the user logged a game by hand on the
 * same day, that entry is taken to be this game.
 * @param api The API to use.
 * @param record The game and how to log it, or without that, to remove it from the timeline.
 * @returns 'logged' if a new entry was created.
 */
export async function syncPlayedGame(
    api: GameProgressApi,
    { gameId, game: played, since }: Pick<PlayedGameRecord, 'gameId' | 'game' | 'since'>,
): Promise<'logged' | undefined> {
    const now = DateTime.now();
    const marker = await getGameMarker(gameId);
    const user: User = (await api.getUser()).data;
    const day = played ? DateTime.fromISO(played.date) : now;
    const [requirement, allEntries] = await Promise.all([
        api.getRequirement(CLASSICAL_GAMES_TASK_ID).then((resp) => resp.data),
        // The task counts the games of the past year.
        listEntriesSince(
            api,
            user.username,
            DateTime.min(day, now.minus({ years: 1 }), since ? DateTime.fromISO(since) : now),
        ),
    ]);
    const entries = allEntries.filter((e) => e.requirementId === requirement.id);
    const progress = user.progress[requirement.id];
    const entry = entries.find((e) => e.gameInfo?.id === marker);

    const save = (update: Pick<Parameters<typeof api.updateUserTimeline>[0], 'updated'>) =>
        api.updateUserTimeline({
            requirementId: requirement.id,
            progress,
            deleted: [],
            ...update,
        });

    if (!played) {
        if (entry?.gameInfo?.headers?.byHand) {
            await save({ updated: [{ ...entry, gameInfo: undefined }] });
        } else if (entry && progress) {
            await removeGameEntry(api, requirement, progress, entries, entry);
        }
        return;
    }

    if (entry) {
        const update = getEntryUpdate(entry, played, now);
        if (update && progress) {
            const added = update.minutesSpent - entry.minutesSpent;
            const total = (progress.minutesSpent?.[entry.cohort] ?? 0) + added;
            await api.updateUserTimeline({
                requirementId: requirement.id,
                progress: {
                    ...progress,
                    minutesSpent: { ...progress.minutesSpent, [entry.cohort]: total },
                },
                updated: [update],
                deleted: [],
            });
        }
        return;
    }

    const byHand = entries.find(
        (e) => !e.gameInfo && e.newCount > e.previousCount && isOnDay(e, day),
    );
    if (byHand && progress) {
        await save({ updated: [{ ...byHand, gameInfo: { id: marker, headers: BY_HAND } }] });
        return;
    }

    const cohort = user.dojoCohort;
    const count = getCurrentCount({ cohort, requirement, progress, timeline: allEntries });
    await createEntry(
        api,
        marker,
        {
            cohort,
            requirementId: requirement.id,
            previousCount: count,
            newCount: count + 1,
            incrementalMinutesSpent: played.minutes,
            date: getEntryDate(played, now),
            notes: played.notes,
        },
        getAutomaticValues(played),
    );
    return 'logged';
}

/** Returns noon of the day of the game, so that it stays on its day in nearby timezones. */
function getEntryDate(played: PlayedGame, now: DateTime): DateTime {
    return DateTime.min(DateTime.fromISO(played.date).set({ hour: 12 }), now);
}

function getAutomaticValues(played: PlayedGame): Record<string, string> {
    return { date: played.date, minutes: `${played.minutes}`, notes: played.notes };
}

/** Returns the entry with the values that the user did not edit updated, if any changed. */
function getEntryUpdate(
    entry: TimelineEntry,
    played: PlayedGame,
    now: DateTime,
): TimelineEntry | undefined {
    const old: AutomaticValues = entry.gameInfo?.headers ?? {};
    const update = { ...entry };
    let changed = false;
    if (old.date && old.date !== played.date && isOnDay(entry, DateTime.fromISO(old.date))) {
        update.date = getEntryDate(played, now).toUTC().toISO() ?? entry.date;
        changed = true;
    }
    if (old.minutes === `${entry.minutesSpent}` && entry.minutesSpent !== played.minutes) {
        update.minutesSpent = played.minutes;
        update.totalMinutesSpent += played.minutes - entry.minutesSpent;
        changed = true;
    }
    if (old.notes === (entry.notes ?? '') && old.notes !== played.notes) {
        update.notes = played.notes;
        changed = true;
    }
    if (!changed || !entry.gameInfo) {
        return undefined;
    }
    update.gameInfo = { ...entry.gameInfo, headers: getAutomaticValues(played) };
    return update;
}

/** Deletes the entry of a played game and takes it off the task's progress. */
async function removeGameEntry(
    api: GameProgressApi,
    requirement: Requirement,
    progress: RequirementProgress,
    entries: TimelineEntry[],
    entry: TimelineEntry,
) {
    const { cohort } = entry;
    const countKey = requirement.numberOfCohorts <= 1 ? ALL_COHORTS : cohort;
    const removed = entry.newCount - entry.previousCount;
    const minutes = (progress.minutesSpent?.[cohort] ?? 0) - entry.minutesSpent;
    await api.updateUserTimeline({
        requirementId: requirement.id,
        progress: {
            ...progress,
            counts: {
                ...progress.counts,
                [countKey]: Math.max(0, (progress.counts?.[countKey] ?? 0) - removed),
            },
            minutesSpent: { ...progress.minutesSpent, [cohort]: Math.max(0, minutes) },
        },
        // The entries logged after it counted it too.
        updated: entries
            .filter(
                (e) =>
                    e.previousCount >= entry.newCount &&
                    e.createdAt > entry.createdAt &&
                    (countKey === ALL_COHORTS || e.cohort === cohort),
            )
            .map((e) => ({
                ...e,
                previousCount: e.previousCount - removed,
                newCount: e.newCount - removed,
            })),
        deleted: [entry],
    });
}
