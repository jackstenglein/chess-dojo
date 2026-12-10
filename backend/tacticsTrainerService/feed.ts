import {
    PutItemCommand,
    QueryCommand,
    ScanCommand,
    ScanCommandInput,
    UpdateItemCommand,
} from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import {
    GetTacticsForgerFeedResponse,
    tacticsForgerDojoTiers,
    TacticsForgerFeedEvent,
    TacticsForgerFeedItem,
    TacticsForgerSummary,
    tacticsForgerTracks,
} from '@jackstenglein/chess-dojo-common/src/tacticsTrainer/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { errToApiGatewayProxyResultV2, requireUserInfo, success } from '../directoryService/api';
import { dynamo } from '../directoryService/database';

/** Same table as progress.ts's tacticsForgerLeaderboardTable (kept here to avoid an import cycle). */
const tacticsForgerLeaderboardTable = `${process.env.stage}-tactics-trainer-leaderboard`;

/** The news feed: set clears, rank-ups and Dojo milestones, kept for good (the app pages through it). */
export const tacticsForgerFeedTable = `${process.env.stage}-tactics-trainer-feed`;
/** Every item shares one partition, sorted by time. */
const FEED_KEY = 'all';
/** Dojo milestones are also kept in their own partition, so their history loads without the rest. */
const MILESTONES_KEY = 'milestones';
/** Items returned per request, at most. */
const FEED_LIMIT = 60;
/** A first save only reports set clears from the last few minutes, not a player's history. */
const FIRST_SAVE_WINDOW_MS = 10 * 60 * 1000;

/**
 * Works out what to post to the feed when a player saves.
 * @param before Their leaderboard numbers as of their last save, or undefined on their first save.
 * @param after Their numbers in this save.
 * @param beforeAt When they last saved (ISO), if they have.
 * @param now The current time in epoch milliseconds.
 * @returns The new set clears (oldest first), then any rank-ups.
 */
export function feedEvents(
    before: TacticsForgerSummary | undefined,
    after: TacticsForgerSummary,
    beforeAt: string | undefined,
    now: number,
): TacticsForgerFeedEvent[] {
    const events: TacticsForgerFeedEvent[] = [];
    const since = beforeAt ? Date.parse(beforeAt) : now - FIRST_SAVE_WINDOW_MS;
    // Only clears that raised the cleared count (so re-sending the same list posts nothing).
    const newClears = Math.max(0, after.setsCleared - (before?.setsCleared ?? 0));
    if (newClears > 0) {
        const clears = (after.recentClears ?? []).filter((c) => c.at > since).slice(-newClears);
        for (const c of clears) {
            events.push({
                type: 'set',
                name: c.name,
                track: c.track,
                set: c.set,
                stars: c.stars,
                ...(c.accuracy != null && { accuracy: c.accuracy }),
            });
        }
    }
    if (before) {
        for (const track of tacticsForgerTracks) {
            const was = before.tracks[track].rank;
            const now_ = after.tracks[track].rank;
            if (now_ && now_ !== was) events.push({ type: 'rank', track, rank: now_ });
        }
    }
    return events;
}

/**
 * Posts events to the feed.
 * @param player Who did them.
 * @param events What they did.
 */
export async function postFeedEvents(
    player: { username: string; displayName: string; cohort?: string },
    events: TacticsForgerFeedEvent[],
): Promise<void> {
    const now = Date.now();
    await Promise.all(
        events.flatMap((event, i) => {
            const createdAt = new Date(now + i).toISOString();
            const sk = `${createdAt}#${player.username}#${i}`;
            const keys = event.type === 'milestone' ? [FEED_KEY, MILESTONES_KEY] : [FEED_KEY];
            return keys.map((feed) => {
                const item: TacticsForgerFeedItem & { feed: string; sk: string } = {
                    ...event,
                    ...player,
                    createdAt,
                    feed,
                    sk,
                };
                return dynamo.send(
                    new PutItemCommand({
                        TableName: tacticsForgerFeedTable,
                        Item: marshall(item, { removeUndefinedValues: true }),
                    }),
                );
            });
        }),
    );
}

/**
 * Handles GET /tactics-trainer/feed. Returns feed items, newest first, a page at a time.
 * Query parameters: `kind=milestones` for only Dojo milestones; `before` (a previous response's
 * `next`) for the page after that one; `limit` (1-60, default 60).
 * @param event The API Gateway proxy event.
 * @returns The items, and `next` when there are older ones.
 */
export const getHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        requireUserInfo(event);
        const params = event.queryStringParameters ?? {};
        const feed = params.kind === 'milestones' ? MILESTONES_KEY : FEED_KEY;
        const limit = Math.min(FEED_LIMIT, Math.max(1, Number(params.limit) || FEED_LIMIT));
        const output = await dynamo.send(
            new QueryCommand({
                TableName: tacticsForgerFeedTable,
                KeyConditionExpression: 'feed = :feed',
                ExpressionAttributeValues: { ':feed': { S: feed } },
                ScanIndexForward: false,
                Limit: limit,
                ExclusiveStartKey: params.before
                    ? { feed: { S: feed }, sk: { S: params.before } }
                    : undefined,
            }),
        );
        const items = (output.Items ?? []).map((raw) => {
            const {
                feed: _feed,
                sk: _sk,
                expiresAt: _exp,
                ...item
            } = unmarshall(raw) as TacticsForgerFeedItem & {
                feed: string;
                sk: string;
                expiresAt?: number;
            };
            return item;
        });
        const next = output.LastEvaluatedKey?.sk?.S;
        const response: GetTacticsForgerFeedResponse = { items, ...(next ? { next } : {}) };
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/** The running Dojo-wide totals live in the feed table under this key (not in the "all" feed). */
const TOTALS_KEY = { feed: { S: 'totals' }, sk: { S: 'dojo' } };
/** Who milestone cards are posted as. */
export const DOJO_PLAYER = { username: 'dojo', displayName: 'The Dojo' };

/** The Dojo-wide totals. */
export interface DojoTotals {
    solved: number;
    setsCleared: number;
}

/**
 * Works out which Dojo-wide tiers a change in the totals reached.
 * @param before The totals before.
 * @param after The totals after.
 * @returns A milestone event per tier crossed (going up), lowest first.
 */
export function milestoneEvents(before: DojoTotals, after: DojoTotals): TacticsForgerFeedEvent[] {
    const events: TacticsForgerFeedEvent[] = [];
    for (const [stat, col] of [
        ['solved', 1],
        ['setsCleared', 2],
    ] as const) {
        for (const tier of tacticsForgerDojoTiers) {
            const value = tier[col];
            if (before[stat] < value && after[stat] >= value) {
                events.push({ type: 'milestone', stat, tier: tier[0], value });
            }
        }
    }
    return events;
}

/**
 * Adds one save's change to the Dojo-wide totals and returns the milestones it reached. The first
 * time (no totals yet) it adds up the leaderboard instead and posts nothing, so the Dojo's past
 * isn't announced all at once.
 * @param delta How much this save changed the player's puzzles solved and sets cleared.
 * @returns The milestones reached.
 */
export async function addToDojoTotals(delta: DojoTotals): Promise<TacticsForgerFeedEvent[]> {
    if (!delta.solved && !delta.setsCleared) return [];
    const output = await dynamo.send(
        new UpdateItemCommand({
            TableName: tacticsForgerFeedTable,
            Key: TOTALS_KEY,
            UpdateExpression: 'ADD solved :s, setsCleared :c',
            ExpressionAttributeValues: {
                ':s': { N: `${delta.solved}` },
                ':c': { N: `${delta.setsCleared}` },
            },
            ReturnValues: 'ALL_NEW',
        }),
    );
    const item = output.Attributes ? unmarshall(output.Attributes) : {};
    if (!item.seeded) {
        await seedDojoTotals();
        return [];
    }
    const after = { solved: Number(item.solved), setsCleared: Number(item.setsCleared) };
    const before = {
        solved: after.solved - delta.solved,
        setsCleared: after.setsCleared - delta.setsCleared,
    };
    return milestoneEvents(before, after);
}

/** Sets the Dojo-wide totals to the sum of the leaderboard (which already has this save). */
async function seedDojoTotals(): Promise<void> {
    const totals = { solved: 0, setsCleared: 0 };
    let startKey: ScanCommandInput['ExclusiveStartKey'];
    do {
        const output = await dynamo.send(
            new ScanCommand({
                TableName: tacticsForgerLeaderboardTable,
                ProjectionExpression: 'solved, setsCleared',
                ExclusiveStartKey: startKey,
            }),
        );
        for (const raw of output.Items ?? []) {
            const row = unmarshall(raw) as Partial<DojoTotals>;
            totals.solved += row.solved ?? 0;
            totals.setsCleared += row.setsCleared ?? 0;
        }
        startKey = output.LastEvaluatedKey;
    } while (startKey);
    await dynamo.send(
        new PutItemCommand({
            TableName: tacticsForgerFeedTable,
            Item: { ...TOTALS_KEY, ...marshall(totals), seeded: { BOOL: true } },
        }),
    );
}
