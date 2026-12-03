import { AttributeValue, ScanCommand } from '@aws-sdk/client-dynamodb';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import {
    ADMIN_USAGE_OVERALL,
    ADMIN_USAGE_PERIODS,
    ADMIN_USAGE_TIERS,
    AdminUsagePeriod,
    AdminUsageTier,
    GetAdminUsageResponse,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { dojoCohorts } from '@jackstenglein/chess-dojo-common/src/database/cohort';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { gunzipSync, gzipSync } from 'zlib';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { dynamo, getUser } from '../directoryService/database';
import { listStatsUsers } from './handlers';
import { AccountKind, getAccountKind } from './stats';
import {
    decodeFacts,
    emptyUsage,
    encodeFacts,
    queryUsage,
    UsageEntry,
    UsageFacts,
    UsageFactsBuilder,
    UsageQuery,
    UsageRequirement,
    usageScorecard,
} from './usage';

const s3 = new S3Client({ region: 'us-east-1' });
const BUCKET = process.env.usageBucket;
const FACTS_KEY = 'usage/facts.bin.gz';
const TIMELINE_TABLE = `${process.env.stage}-timeline`;
const REQUIREMENTS_TABLE = `${process.env.stage}-requirements`;

/** How many parts the timeline scan is split into, read in parallel. */
const SCAN_SEGMENTS = 8;

/** The timeline attributes the facts are built from. */
const ENTRY_ATTRIBUTES = [
    'owner',
    'id',
    'requirementId',
    'requirementName',
    'requirementCategory',
    'isCustomRequirement',
    'cohort',
    'totalCount',
    'previousCount',
    'newCount',
    'dojoPoints',
    'minutesSpent',
    'date',
    'createdAt',
] as const;

/** The facts last loaded, kept between requests while the function stays warm. */
let cached: { etag: string; facts: UsageFacts } | undefined;

/**
 * Handles GET /admin/site-stats/usage. Admins only. Returns training plan
 * usage for the period, kind of member, cohort and window asked for.
 */
export const getUsageHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const caller = await getUser(username);
        if (!caller.isAdmin) {
            throw new ApiError({
                statusCode: 403,
                publicMessage: 'You must be an admin to perform this action',
            });
        }

        const params = event.queryStringParameters ?? {};
        const query: UsageQuery = {
            period: oneOf(params.period, ADMIN_USAGE_PERIODS, 'week'),
            tier: oneOf(params.tier, ADMIN_USAGE_TIERS, 'all'),
            cohort: params.cohort ?? '',
            window: params.window || ADMIN_USAGE_OVERALL,
        };

        const facts = await loadFacts();
        if (facts && params.only === 'scorecard') {
            return success({
                ...emptyUsage(query),
                builtAt: facts.builtAt,
                scorecard: usageScorecard(facts),
            } satisfies GetAdminUsageResponse);
        }
        const response: GetAdminUsageResponse = facts
            ? {
                  builtAt: facts.builtAt,
                  ...queryUsage(facts, query, new Date()),
                  scorecard: usageScorecard(facts),
              }
            : emptyUsage(query);
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

function oneOf<T extends AdminUsagePeriod | AdminUsageTier>(
    value: string | undefined,
    options: readonly T[],
    fallback: T,
): T {
    return options.find((option) => option === value) ?? fallback;
}

/** Returns the saved facts, or undefined if they were never built. */
async function loadFacts(): Promise<UsageFacts | undefined> {
    try {
        const output = await s3.send(
            new GetObjectCommand({ Bucket: BUCKET, Key: FACTS_KEY, IfNoneMatch: cached?.etag }),
        );
        const bytes = await output.Body?.transformToByteArray();
        if (!bytes) return cached?.facts;
        cached = { etag: output.ETag ?? '', facts: decodeFacts(gunzipSync(bytes)) };
        return cached.facts;
    } catch (err) {
        const { name, $metadata } = err as {
            name?: string;
            $metadata?: { httpStatusCode?: number };
        };
        if ($metadata?.httpStatusCode === 304) return cached?.facts;
        if (name === 'NoSuchKey') return undefined;
        throw err;
    }
}

/**
 * Runs nightly: reads the whole timeline, condenses it into usage facts and
 * saves them for the usage endpoint.
 */
export const buildUsageHandler = async () => {
    const now = new Date();
    const [users, requirements] = await Promise.all([listStatsUsers(), listRequirements()]);
    const kinds = new Map<string, AccountKind>(
        users.map((user) => [user.username, getAccountKind(user)]),
    );
    const builder = new UsageFactsBuilder(kinds, dojoCohorts, requirements, now);

    await Promise.all(
        Array.from({ length: SCAN_SEGMENTS }, (_, segment) => scanTimeline(segment, builder)),
    );

    const facts = builder.build();
    const body = gzipSync(encodeFacts(facts));
    await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: FACTS_KEY, Body: body }));
    console.log('Saved usage facts', {
        rows: facts.rows,
        skipped: builder.skipped,
        members: facts.userKinds.length,
        tasks: facts.tasks.length,
        bytes: body.length,
        seconds: (Date.now() - now.getTime()) / 1000,
    });
};

/** Adds one segment of the timeline table to the builder. */
async function scanTimeline(segment: number, builder: UsageFactsBuilder) {
    const names = Object.fromEntries(ENTRY_ATTRIBUTES.map((name) => [`#${name}`, name]));
    let startKey: Record<string, AttributeValue> | undefined;
    do {
        const output = await dynamo.send(
            new ScanCommand({
                TableName: TIMELINE_TABLE,
                Segment: segment,
                TotalSegments: SCAN_SEGMENTS,
                ProjectionExpression: Object.keys(names).join(', '),
                ExpressionAttributeNames: names,
                ExclusiveStartKey: startKey,
            }),
        );
        for (const item of output.Items ?? []) {
            builder.add(toEntry(item));
        }
        startKey = output.LastEvaluatedKey;
    } while (startKey);
}

/** Reads the entry fields straight from the item; there are millions, so no general unmarshall. */
function toEntry(item: Record<string, AttributeValue>): UsageEntry {
    const number = (value: AttributeValue | undefined) =>
        value?.N === undefined ? undefined : Number(value.N);
    return {
        owner: item.owner?.S,
        id: item.id?.S,
        requirementId: item.requirementId?.S,
        requirementName: item.requirementName?.S,
        requirementCategory: item.requirementCategory?.S,
        isCustomRequirement: item.isCustomRequirement?.BOOL,
        cohort: item.cohort?.S,
        totalCount: number(item.totalCount),
        previousCount: number(item.previousCount),
        newCount: number(item.newCount),
        dojoPoints: number(item.dojoPoints),
        minutesSpent: number(item.minutesSpent),
        date: item.date?.S,
        createdAt: item.createdAt?.S,
    };
}

/** Returns every Dojo task with the cohorts it is open to. */
async function listRequirements(): Promise<UsageRequirement[]> {
    const requirements: UsageRequirement[] = [];
    let startKey: Record<string, AttributeValue> | undefined;
    do {
        const output = await dynamo.send(
            new ScanCommand({
                TableName: REQUIREMENTS_TABLE,
                ProjectionExpression: '#id, #name, #category, #counts',
                ExpressionAttributeNames: {
                    '#id': 'id',
                    '#name': 'name',
                    '#category': 'category',
                    '#counts': 'counts',
                },
                ExclusiveStartKey: startKey,
            }),
        );
        for (const item of output.Items ?? []) {
            if (!item.id?.S) continue;
            requirements.push({
                id: item.id.S,
                name: item.name?.S,
                category: item.category?.S,
                counts: Object.fromEntries(Object.keys(item.counts?.M ?? {}).map((c) => [c, 1])),
            });
        }
        startKey = output.LastEvaluatedKey;
    } while (startKey);
    return requirements;
}
