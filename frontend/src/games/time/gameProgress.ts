import { stripTagValue } from '@/api/gameApi';
import { RequirementApiContextType } from '@/api/requirementApi';
import { UserApiContextType } from '@/api/userApi';
import { ANNOTATE_GAMES_TASK_ID } from '@/components/profile/trainingPlan/suggestedTasks';
import { Game } from '@/database/game';
import { getCurrentCount } from '@/database/requirement';
import { TimelineEntry } from '@/database/timeline';
import { logger } from '@/logging/logger';
import { DateTime } from 'luxon';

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

/** Creates a timeline entry and marks it as belonging to the game. */
async function createEntry(
    api: GameProgressApi,
    marker: string,
    request: Parameters<GameProgressApi['updateUserProgress']>[0],
) {
    const { user, timelineEntry } = (await api.updateUserProgress(request)).data;
    try {
        await api.updateUserTimeline({
            requirementId: request.requirementId,
            progress: user.progress[request.requirementId],
            updated: [{ ...timelineEntry, gameInfo: { id: marker, headers: {} } }],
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
