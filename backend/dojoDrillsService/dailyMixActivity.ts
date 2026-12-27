import {
    ConditionalCheckFailedException,
    PutItemCommand,
    UpdateItemCommand,
} from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import { dojoCohorts } from '@jackstenglein/chess-dojo-common/src/database/cohort';
import {
    CustomTask,
    RequirementProgress,
    ScoreboardDisplay,
} from '@jackstenglein/chess-dojo-common/src/database/requirement';
import {
    RequirementCategory,
    TimelineEntry,
} from '@jackstenglein/chess-dojo-common/src/database/timeline';
import { SubscriptionStatus, User } from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    DAILY_MIX_LEVELS,
    DAILY_MIX_TASK_ID,
    DailyMixLevel,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { randomUUID } from 'crypto';
import { dynamo, USER_TABLE } from '../directoryService/database';
import { StoredEntry } from './dailyMixCore';
import { activityKey, dailyMixTable, get } from './dailyMixTable';

const timelineTable = `${process.env.stage}-timeline`;

/** Sets finished within this time of starting the first one are one activity. */
const SESSION_MS = 45 * 60_000;

const TASK_NAME = 'Daily Mix';
const SUFFIX = 'Minutes';
/** The key of progress that carries over from one cohort to the next. */
const ALL_COHORTS = 'ALL_COHORTS';
const LEVEL_NAMES: Record<DailyMixLevel, string> = {
    easy: 'Light',
    medium: 'Medium',
    hard: 'Hard',
};

/** Sets a member finished one after the other. It is one entry on their timeline. */
export interface DailyMixSession {
    /** The id of the timeline entry. */
    entryId: string;
    cohort: string;
    /** When the first set was started. */
    startedAt: string;
    /** The time spent on the puzzles. */
    ms: number;
    sets: Pick<StoredEntry, 'date' | 'level'>[];
}

/** The minutes that are logged: whole ones, and at least one. */
export const minutesOf = (ms: number) => Math.max(1, Math.round(ms / 60_000));

/**
 * Adds a set that was just finished to the session it belongs to, or starts a new one.
 * @param last The member's last session.
 */
export function addToSession(
    last: DailyMixSession | undefined,
    { cohort, date, level, answers }: StoredEntry,
    now: Date,
): DailyMixSession {
    const ms = answers.reduce((total, a) => total + a.ms, 0);
    if (
        last &&
        last.cohort === cohort &&
        now.getTime() - new Date(last.startedAt).getTime() <= SESSION_MS
    ) {
        return { ...last, ms: last.ms + ms, sets: [...last.sets, { date, level }] };
    }
    return {
        entryId: `${now.toISOString().slice(0, 10)}_${randomUUID()}`,
        cohort,
        startedAt: new Date(now.getTime() - ms).toISOString(),
        ms,
        sets: [{ date, level }],
    };
}

/** What the activity feed says, e.g. "Solved the Light and Hard Daily Mix in 12:05". */
export function sessionNotes({ sets, ms }: Pick<DailyMixSession, 'sets' | 'ms'>): string {
    const seconds = Math.round(ms / 1000);
    const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    const levels = DAILY_MIX_LEVELS.filter((l) => sets.some((s) => s.level === l));
    const oneDay = new Set(sets.map((s) => s.date)).size === 1;
    if (!oneDay) return `Solved ${sets.length} Daily Mix sets in ${time}`;
    if (levels.length === DAILY_MIX_LEVELS.length) return `Solved the Daily Mix in ${time}`;
    return `Solved the ${levels.map((l) => LEVEL_NAMES[l]).join(' and ')} Daily Mix in ${time}`;
}

/** The task on the member's training plan. It only counts time and has no goal. */
export function dailyMixTask(username: string, now: string): CustomTask {
    return {
        id: DAILY_MIX_TASK_ID,
        owner: username,
        name: TASK_NAME,
        description: 'Time spent on the Daily Mix, logged automatically.',
        counts: Object.fromEntries(dojoCohorts.map((c) => [c, 0])),
        scoreboardDisplay: ScoreboardDisplay.NonDojo,
        category: RequirementCategory.Tactics,
        numberOfCohorts: 1,
        progressBarSuffix: SUFFIX,
        updatedAt: now,
    };
}

/** The member's own plan, if they train on one, as it is saved with everything they log. */
export function planOf(
    user: Pick<User, 'activePlanId' | 'customPlans' | 'subscriptionStatus'>,
): Pick<TimelineEntry, 'planId' | 'planBucketName' | 'planBucketColor'> {
    // Subscribers always train on the Dojo plan.
    if (!user.activePlanId || user.subscriptionStatus === SubscriptionStatus.Subscribed) return {};
    const plan = user.customPlans?.find((p) => p.id === user.activePlanId);
    const bucket = plan?.buckets?.find((b) => b.taskIds?.includes(DAILY_MIX_TASK_ID));
    return {
        ...(plan && { planId: plan.id }),
        ...(bucket && { planBucketName: bucket.name, planBucketColor: bucket.color }),
    };
}

/** Adds minutes to the member's progress on the task. */
export function addMinutes(
    before: RequirementProgress | undefined,
    cohort: string,
    minutes: number,
    now: string,
): RequirementProgress {
    return {
        requirementId: DAILY_MIX_TASK_ID,
        counts: {
            ...before?.counts,
            [ALL_COHORTS]: (before?.counts?.[ALL_COHORTS] ?? 0) + minutes,
        },
        minutesSpent: {
            ...before?.minutesSpent,
            [cohort]: (before?.minutesSpent?.[cohort] ?? 0) + minutes,
        },
        updatedAt: now,
    };
}

/**
 * Logs a set that a member just finished: an entry in the activity feed, and its time on the
 * Daily Mix task in the Tactics part of their training plan. Sets done one after the other share
 * an entry. Call this once per finished set.
 */
export async function logActivity(user: User, entry: StoredEntry) {
    // The activity feed is by cohort, so it has no place for members without one.
    if (!entry.cohort) return;
    const now = new Date();
    const key = activityKey(user.username);
    const last = await get<DailyMixSession>(key);
    let session = addToSession(last, entry, now);
    if (session.entryId === last?.entryId) {
        const minutes = minutesOf(session.ms) - minutesOf(last.ms);
        const progress = addMinutes(progressOf(user), entry.cohort, minutes, now.toISOString());
        if (await updateEntry(user.username, session, progress)) {
            await Promise.all([saveProgress(user, progress), saveSession(key, session)]);
            return;
        }
        // The member deleted the entry, so this set gets one of its own.
        session = addToSession(undefined, entry, now);
    }

    const minutes = minutesOf(session.ms);
    const progress = addMinutes(progressOf(user), entry.cohort, minutes, now.toISOString());
    const newCount = progress.counts?.[ALL_COHORTS] ?? 0;
    const item: TimelineEntry = {
        owner: user.username,
        id: session.entryId,
        ownerDisplayName: user.displayName || user.username,
        requirementId: DAILY_MIX_TASK_ID,
        requirementName: TASK_NAME,
        requirementCategory: RequirementCategory.Tactics,
        // Like the Tactics Forger's, so that the time shows as any other training does.
        isCustomRequirement: false,
        scoreboardDisplay: ScoreboardDisplay.NonDojo,
        progressBarSuffix: SUFFIX,
        cohort: entry.cohort,
        totalCount: 0,
        previousCount: newCount - minutes,
        newCount,
        dojoPoints: 0,
        totalDojoPoints: 0,
        minutesSpent: minutes,
        totalMinutesSpent: progress.minutesSpent[entry.cohort],
        date: now.toISOString(),
        createdAt: now.toISOString(),
        notes: sessionNotes(session),
        comments: null,
        reactions: {},
        ...planOf(user),
    };
    await dynamo.send(
        new PutItemCommand({
            TableName: timelineTable,
            Item: marshall(item, { removeUndefinedValues: true }),
        }),
    );
    await Promise.all([saveProgress(user, progress), saveSession(key, session)]);
}

const progressOf = (user: User): RequirementProgress | undefined =>
    user.progress?.[DAILY_MIX_TASK_ID];

/** Updates the entry of a session. Returns false if there is none anymore. */
async function updateEntry(
    owner: string,
    session: DailyMixSession,
    progress: RequirementProgress,
): Promise<boolean> {
    try {
        await dynamo.send(
            new UpdateItemCommand({
                TableName: timelineTable,
                Key: marshall({ owner, id: session.entryId }),
                // Only these, so that comments and reactions stay.
                UpdateExpression:
                    'SET minutesSpent = :minutes, totalMinutesSpent = :total, newCount = :count, notes = :notes',
                ConditionExpression: 'attribute_exists(id)',
                ExpressionAttributeValues: marshall({
                    ':minutes': minutesOf(session.ms),
                    ':total': progress.minutesSpent[session.cohort],
                    ':count': progress.counts?.[ALL_COHORTS] ?? 0,
                    ':notes': sessionNotes(session),
                }),
            }),
        );
        return true;
    } catch (err) {
        if (err instanceof ConditionalCheckFailedException) return false;
        throw err;
    }
}

/** Saves the progress, and puts the task on the member's training plan if it is not there. */
async function saveProgress(user: User, progress: RequirementProgress) {
    const hasTask = user.customTasks?.some((t) => t.id === DAILY_MIX_TASK_ID);
    const task = dailyMixTask(user.username, progress.updatedAt);
    // New members have no list of tasks or no progress yet, and nothing can be added to those.
    const setTask = user.customTasks
        ? 'customTasks = list_append(customTasks, :task)'
        : 'customTasks = :task';
    await dynamo.send(
        new UpdateItemCommand({
            TableName: USER_TABLE,
            Key: marshall({ username: user.username }),
            UpdateExpression: [
                `SET ${user.progress ? '#progress.#id' : '#progress'} = :progress`,
                'updatedAt = :now',
                ...(hasTask ? [] : [setTask]),
            ].join(', '),
            ConditionExpression: 'attribute_exists(username)',
            ExpressionAttributeNames: {
                '#progress': 'progress',
                ...(user.progress && { '#id': DAILY_MIX_TASK_ID }),
            },
            ExpressionAttributeValues: marshall({
                ':progress': user.progress ? progress : { [DAILY_MIX_TASK_ID]: progress },
                ':now': progress.updatedAt,
                ...(!hasTask && { ':task': [task] }),
            }),
        }),
    );
}

async function saveSession(key: ReturnType<typeof activityKey>, session: DailyMixSession) {
    await dynamo.send(
        new PutItemCommand({ TableName: dailyMixTable, Item: { ...key, ...marshall(session) } }),
    );
}
