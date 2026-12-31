import { AttributeValue, ScanCommand } from '@aws-sdk/client-dynamodb';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import {
    ADMIN_USAGE_OVERALL,
    ADMIN_USAGE_PERIODS,
    ADMIN_USAGE_TIERS,
    AdminDashboard,
    AdminLifetime,
    AdminResults,
    AdminTacticsTool,
    AdminUsagePeriod,
    AdminUsageTier,
    GetAdminUsageResponse,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { dojoCohorts } from '@jackstenglein/chess-dojo-common/src/database/cohort';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import Stripe from 'stripe';
import { gunzipSync, gzipSync } from 'zlib';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { dynamo, getUser } from '../directoryService/database';
import { getSecret } from '../roundRobinService/secret';
import { ActiveDays, buildDashboard } from './dashboard';
import { usageEngagement } from './engagement';
import { readPaymentAnalytics, SubscriptionEnd } from './firstPayments';
import { listStarterRequirements, listStatsUsers } from './handlers';
import { LifetimeBuilder, StripeSubscription, subscriptionHistory, WixExport } from './lifetime';
import { MemberJourneyBuilder } from './memberJourney';
import { forgerSetCompletedAt, ResultsBuilder, VisionEvent } from './results';
import { dailyRevenue, mergeRevenue, PaidInvoice, revenueReadFrom, SavedRevenue } from './revenue';
import { computeStarterStats, StarterMemberPlan, starterTaskIds } from './starter';
import { buildCustomPlanUsage, buildStarterProgress } from './starterProgress';
import { AccountKind, getAccountKind, StatsUser } from './stats';
import {
    decodeFacts,
    emptyUsage,
    encodeFacts,
    endOfLastFullDay,
    queryUsage,
    UsageEntry,
    UsageFacts,
    UsageFactsBuilder,
    UsageQuery,
    UsageRequirement,
    usageScorecard,
} from './usage';
import { readWebsiteTraffic } from './websiteTraffic';

const s3 = new S3Client({ region: 'us-east-1' });
const BUCKET = process.env.usageBucket;
const FACTS_KEY = 'usage/facts.bin.gz';
const LIFETIME_KEY = 'usage/lifetime.json';
const DASHBOARD_KEY = 'usage/dashboard.json';
const RESULTS_KEY = 'usage/results.json';
/**
 * Revenue per day, kept so that each build only reads the recent invoices
 * again. Under private/ because that is the only folder the build may read.
 */
const REVENUE_KEY = 'private/revenue.json';
/** How long reading invoices may take before the build goes on without the revenue. */
const REVENUE_BUDGET_MS = 10 * 60 * 1000;
/** An export of the subscriptions sold on the old Wix site, uploaded by hand. Holds emails. */
const WIX_KEY = 'private/wix-subscriptions.json';
const TIMELINE_TABLE = `${process.env.stage}-timeline`;
const REQUIREMENTS_TABLE = `${process.env.stage}-requirements`;

/** The table each tactics trainer saves its attempts in, one row per attempt. */
const TACTICS_TABLES: Record<Exclude<AdminTacticsTool, 'forger' | 'vision'>, string> = {
    rush: `${process.env.stage}-puzzle-rush-results`,
    checkmate: `${process.env.stage}-puzzle-results`,
    mateInOne: `${process.env.stage}-mate-in-one-results`,
    squareColors: `${process.env.stage}-square-color-results`,
};
/** The Tactics Forger keeps one row per player: their whole saved state, gzipped. */
const FORGER_PROGRESS_TABLE = `${process.env.stage}-tactics-trainer-progress`;
/** The Vision Trainer keeps one row per thing a player did (dojoDrillsService). */
const VISION_EVENTS_TABLE = `${process.env.stage}-dojo-drills-events`;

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
    'progressBarSuffix',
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

        if (params.only === 'dashboard') {
            const dashboard = await loadJson<AdminDashboard>(DASHBOARD_KEY);
            return success({
                ...emptyUsage(query),
                builtAt: dashboard?.builtAt ?? null,
                dashboard,
            } satisfies GetAdminUsageResponse);
        }

        if (params.only === 'results') {
            const results = await loadJson<AdminResults>(RESULTS_KEY);
            return success({
                ...emptyUsage(query),
                builtAt: results?.builtAt ?? null,
                results,
            } satisfies GetAdminUsageResponse);
        }

        const facts = await loadFacts();
        if (facts && params.only === 'scorecard') {
            return success({
                ...emptyUsage(query),
                builtAt: facts.builtAt,
                scorecard: usageScorecard(facts),
            } satisfies GetAdminUsageResponse);
        }
        if (facts && params.only === 'engagement') {
            return success({
                ...emptyUsage(query),
                builtAt: facts.builtAt,
                engagement: usageEngagement(facts),
                lifetime: await loadJson<AdminLifetime>(LIFETIME_KEY),
            } satisfies GetAdminUsageResponse);
        }
        const response: GetAdminUsageResponse = facts
            ? {
                  builtAt: facts.builtAt,
                  ...queryUsage(facts, query, new Date(facts.builtAt)),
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
    const startedAt = new Date();
    // Counts whole days only: the build runs just after midnight UTC, so the
    // day that has just begun would show as an almost empty newest day.
    const now = endOfLastFullDay(startedAt);
    const [requirements, starterRequirements] = await Promise.all([
        listRequirements(),
        listStarterRequirements(),
    ]);
    const users = await listStatsUsers(starterTaskIds(starterRequirements), [
        'ratingHistories',
        'paymentInfo.updatedAt',
        'paymentInfo.preservedCustomerId',
        'subscriptionTier',
        'email',
        'wixEmail',
    ]);
    const wix = loadJson<WixExport>(WIX_KEY);
    const billing = await loadSubscriptionHistory(users, now, wix);
    const history = billing?.history;
    const journey =
        history &&
        new MemberJourneyBuilder(
            users,
            history,
            now.getTime(),
            new Map(requirements.map((task) => [task.id, task.category ?? 'Other'])),
        );
    // Reads Stripe while the rest is built; awaited once the dashboard needs it.
    const revenue = loadRevenue(now);
    const traffic = loadWebsiteTraffic();
    const taskUnits = new Map(requirements.map((r) => [r.id, r.unit ?? '']));
    const lifetime = history && new LifetimeBuilder(history, taskUnits, now);
    const taskSizes = new Map(requirements.map((r) => [r.id, r.size ?? 0]));
    const results = history && new ResultsBuilder(history, taskUnits, now, taskSizes);
    const activeDays = history && new ActiveDays(history);
    const kinds = new Map<string, AccountKind>(
        users.map((user) => [user.username, getAccountKind(user)]),
    );
    const created = new Map<string, number>();
    for (const user of users) {
        const time = user.createdAt ? Date.parse(user.createdAt) : NaN;
        if (!Number.isNaN(time)) created.set(user.username, Math.floor(time / 86_400_000));
    }
    const builder = new UsageFactsBuilder(kinds, dojoCohorts, requirements, now, created);

    const [payments] = await Promise.all([
        billing && loadPaymentAnalytics(users, now, wix, billing.subscriptionEnds),
        ...Array.from({ length: SCAN_SEGMENTS }, (_, segment) =>
            scanTimeline(segment, builder, (entry) => {
                lifetime?.add(entry);
                results?.add(entry);
                activeDays?.add(entry);
                journey?.add(entry);
            }),
        ),
    ]);

    const facts = builder.build();
    const body = gzipSync(encodeFacts(facts));
    await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: FACTS_KEY, Body: body }));
    console.log('Saved usage facts', {
        rows: facts.rows,
        skipped: builder.skipped,
        members: facts.userKinds.length,
        tasks: facts.tasks.length,
        bytes: body.length,
        seconds: (Date.now() - startedAt.getTime()) / 1000,
    });

    if (lifetime) {
        users.forEach((user) => lifetime.addRatings(user));
        const totals = lifetime.build();
        await saveJson(LIFETIME_KEY, totals);
        console.log('Saved lifetime totals', totals);
    }

    if (results) {
        await Promise.all([
            ...Object.entries(TACTICS_TABLES).map(([tool, table]) =>
                scanAttempts(table, (username, createdAt, seconds) =>
                    results.addTactic(tool as AdminTacticsTool, username, createdAt, seconds),
                ),
            ),
            scanForgerActivity(
                (username, createdAt, seconds) =>
                    results.addTactic('forger', username, createdAt, seconds),
                (username, completedAt) => results.addForgerSet(username, completedAt),
            ),
            scanVisionEvents((event) => results.addVision(event)),
        ]);
        users.forEach((user) => results.addRatings(user));
        const built = results.build();
        await saveJson(RESULTS_KEY, built);
        console.log('Saved results', {
            firstDay: built.firstDay,
            days: built.days,
            units: Object.keys(built.units).length,
        });
    }

    if (history && activeDays) {
        const starterPercent = new Map<string, number>();
        computeStarterStats(users, starterRequirements, undefined, (user, percent) =>
            starterPercent.set(user.username, percent),
        );
        const dashboard = buildDashboard(users, history, activeDays.days, starterPercent, now);
        // Everyone who began the plan, with no cut-off: the chart starts at the launch itself.
        const starterPlans = new Map<string, StarterMemberPlan>();
        computeStarterStats(users, starterRequirements, 0, (user, _percent, plan, tasks) => {
            starterPlans.set(user.username, plan);
            journey?.addStarter(user, tasks);
        });
        dashboard.starterProgress = buildStarterProgress(users, history, starterPlans, now);
        dashboard.customPlanUsage = buildCustomPlanUsage(users, history, now);
        dashboard.firstPayments = payments?.months;
        dashboard.memberJourney = journey?.build(payments || undefined);
        const saved = await revenue;
        if (saved) {
            dashboard.revenue = dailyRevenue(
                saved,
                dashboard.firstDay,
                dashboard.freeSignups.length,
            );
        }
        dashboard.websiteTraffic = await traffic;
        await saveJson(DASHBOARD_KEY, dashboard);
        console.log('Saved dashboard', {
            firstDay: dashboard.firstDay,
            days: dashboard.freeSignups.length,
            paidMembers: history.periods.size,
            sources: dashboard.sources,
        });
    }
};

function saveJson(key: string, value: unknown) {
    return s3.send(
        new PutObjectCommand({
            Bucket: BUCKET,
            Key: key,
            Body: JSON.stringify(value),
            ContentType: 'application/json',
        }),
    );
}

/**
 * Reads every subscription from Stripe and works out when each member was
 * subscribed. Returns undefined if Stripe cannot be read, so the usage facts
 * are still built.
 */
async function loadSubscriptionHistory(
    users: StatsUser[],
    now: Date,
    wixExport: Promise<WixExport | undefined>,
) {
    try {
        const [subscriptions, wix] = await Promise.all([listStripeSubscriptions(), wixExport]);
        return {
            history: subscriptionHistory(users, subscriptions, now, wix),
            subscriptionEnds: new Map(
                subscriptions.flatMap(({ id, end, reason }) =>
                    end ? [[id, { at: end * 1000, reason }] as const] : [],
                ),
            ),
        };
    } catch (err) {
        console.error('Failed to read subscriptions from Stripe; skipping the totals', err);
        return undefined;
    }
}

async function loadWebsiteTraffic() {
    try {
        const secret = await getSecret(`chess-dojo-${process.env.stage}-ga4Reporting`);
        return secret ? await readWebsiteTraffic(secret) : undefined;
    } catch (error) {
        const name = error instanceof Error ? error.name : 'UnknownError';
        if (name !== 'ResourceNotFoundException') {
            console.error('Failed to read GA4 website traffic', name);
        }
        return undefined;
    }
}

/**
 * Returns the revenue per day from the paid invoices in Stripe, reading only
 * the recent ones once the older days are saved. Read-only in Stripe. Returns
 * undefined, and logs why, if it fails or takes too long.
 */
async function loadRevenue(now: Date): Promise<SavedRevenue | undefined> {
    const deadline = Date.now() + REVENUE_BUDGET_MS;
    try {
        const saved = await loadJson<SavedRevenue>(REVENUE_KEY);
        const from = revenueReadFrom(saved, now);
        const key = await getSecret(`chess-dojo-${process.env.stage}-stripeKey`);
        if (!key) throw new Error('No Stripe key');
        const stripe = new Stripe(key);
        const invoices: PaidInvoice[] = [];
        for await (const invoice of stripe.invoices.list({
            status: 'paid',
            created: { gte: from },
            limit: 100,
        })) {
            if (Date.now() > deadline) throw new Error('Reading invoices took too long');
            invoices.push({
                created: invoice.created,
                amountPaid: invoice.amount_paid,
                currency: invoice.currency,
            });
        }
        const merged = mergeRevenue(saved, invoices, from, now);
        await saveJson(REVENUE_KEY, merged);
        console.log('Saved revenue', { invoices: invoices.length, from });
        return merged;
    } catch (err) {
        console.error('Failed to read invoices from Stripe; skipping the revenue', err);
        return undefined;
    }
}

/** Returns every subscription in Stripe, whatever its status. Read-only. */
async function listStripeSubscriptions(): Promise<
    (StripeSubscription & { id: string; reason?: SubscriptionEnd['reason'] })[]
> {
    const stripe = await getStripe();
    const subscriptions: (StripeSubscription & {
        id: string;
        reason?: SubscriptionEnd['reason'];
    })[] = [];
    for await (const subscription of stripe.subscriptions.list({ status: 'all', limit: 100 })) {
        subscriptions.push({
            id: subscription.id,
            reason: subscription.cancellation_details?.reason,
            customer:
                typeof subscription.customer === 'string'
                    ? subscription.customer
                    : subscription.customer.id,
            username: subscription.metadata?.username,
            status: subscription.status,
            start: subscription.start_date,
            end: subscription.ended_at,
            tier: subscription.items?.data[0]?.price?.metadata?.tier,
        });
    }
    return subscriptions;
}

async function getStripe() {
    const key = await getSecret(`chess-dojo-${process.env.stage}-stripeKey`);
    if (!key) throw new Error('No Stripe key');
    return new Stripe(key);
}

async function loadPaymentAnalytics(
    users: StatsUser[],
    now: Date,
    wix: Promise<WixExport | undefined>,
    subscriptionEnds: ReadonlyMap<string, SubscriptionEnd>,
) {
    try {
        return await readPaymentAnalytics(
            await getStripe(),
            users,
            await wix,
            now,
            subscriptionEnds,
        );
    } catch (err) {
        console.error('Failed to read first subscription payments from Stripe', err);
        return undefined;
    }
}

/** Returns a saved JSON file, or undefined if it was never built. */
async function loadJson<T>(key: string): Promise<T | undefined> {
    try {
        const output = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
        const body = await output.Body?.transformToString();
        return body ? (JSON.parse(body) as T) : undefined;
    } catch (err) {
        if ((err as { name?: string }).name === 'NoSuchKey') return undefined;
        throw err;
    }
}

type OnAttempt = (
    username: string | undefined,
    createdAt: string | undefined,
    seconds: number,
) => void;

/**
 * Reads finished sets and time spent on individual puzzles from saved Forger progress.
 */
async function scanForgerActivity(
    onAttempt: OnAttempt,
    onSet: (username: string | undefined, completedAt: string) => void,
) {
    try {
        let startKey: Record<string, AttributeValue> | undefined;
        do {
            const output = await dynamo.send(
                new ScanCommand({
                    TableName: FORGER_PROGRESS_TABLE,
                    ProjectionExpression: '#username, #progress',
                    ExpressionAttributeNames: { '#username': 'username', '#progress': 'progress' },
                    ExclusiveStartKey: startKey,
                }),
            );
            for (const item of output.Items ?? []) {
                if (!item.progress?.B) continue;
                try {
                    const progress = JSON.parse(
                        gunzipSync(item.progress.B).toString('utf8'),
                    ) as ForgerProgress;
                    for (const session of progress.sessions ?? []) {
                        for (const set of session.sets ?? []) {
                            const end = forgerSetCompletedAt(set, session.end ?? session.start);
                            if (end) onSet(item.username?.S, end);
                        }
                        // attempt: [theme, rating, solved first try, ms, puzzle id, detail]
                        for (const attempt of session.attempts ?? []) {
                            const detail = attempt[5] as { at?: number; total?: number } | null;
                            const time = detail?.at ?? session.start;
                            const ms = Number(detail?.total ?? attempt[3]) || 0;
                            if (!time) continue;
                            onAttempt(item.username?.S, new Date(time).toISOString(), ms / 1000);
                        }
                    }
                } catch (err) {
                    console.error('Failed to read one Tactics Forger save; skipping it', err);
                }
            }
            startKey = output.LastEvaluatedKey;
        } while (startKey);
    } catch (err) {
        console.error(`Failed to read ${FORGER_PROGRESS_TABLE}; skipping its activity`, err);
    }
}

/** The part of a Tactics Forger save the stats read. */
interface ForgerProgress {
    sessions?: { start?: number; end?: number; attempts?: unknown[][]; sets?: unknown[][] }[];
}

/**
 * Reads who made each attempt in a tactics trainer, when and for how long. A
 * table that cannot be read is skipped, so the rest is still built.
 */
async function scanAttempts(table: string, onAttempt: OnAttempt) {
    try {
        let startKey: Record<string, AttributeValue> | undefined;
        do {
            const output = await dynamo.send(
                new ScanCommand({
                    TableName: table,
                    ProjectionExpression: '#username, #createdAt, #total, #spent',
                    ExpressionAttributeNames: {
                        '#username': 'username',
                        '#createdAt': 'createdAt',
                        // Runs save totalTimeSeconds; checkmate trainer puzzles timeSpentSeconds.
                        '#total': 'totalTimeSeconds',
                        '#spent': 'timeSpentSeconds',
                    },
                    ExclusiveStartKey: startKey,
                }),
            );
            for (const item of output.Items ?? []) {
                const seconds = Number(item.totalTimeSeconds?.N ?? item.timeSpentSeconds?.N) || 0;
                onAttempt(item.username?.S, item.createdAt?.S, seconds);
            }
            startKey = output.LastEvaluatedKey;
        } while (startKey);
    } catch (err) {
        console.error(`Failed to read ${table}; skipping its attempts`, err);
    }
}

/**
 * Reads what members did in the Vision Trainer. If the table cannot be read it is
 * skipped, so the rest is still built.
 */
async function scanVisionEvents(onEvent: (event: VisionEvent) => void) {
    try {
        let startKey: Record<string, AttributeValue> | undefined;
        do {
            const output = await dynamo.send(
                new ScanCommand({
                    TableName: VISION_EVENTS_TABLE,
                    ProjectionExpression: '#username, #at, #type, #ms',
                    ExpressionAttributeNames: {
                        '#username': 'username',
                        '#at': 'at',
                        '#type': 'type',
                        '#ms': 'ms',
                    },
                    ExclusiveStartKey: startKey,
                }),
            );
            for (const item of output.Items ?? []) {
                onEvent({
                    username: item.username?.S,
                    at: item.at?.S,
                    type: item.type?.S,
                    ms: Number(item.ms?.N) || 0,
                });
            }
            startKey = output.LastEvaluatedKey;
        } while (startKey);
    } catch (err) {
        console.error(`Failed to read ${VISION_EVENTS_TABLE}; skipping its activity`, err);
    }
}

/** Adds one segment of the timeline table to the builder. */
async function scanTimeline(
    segment: number,
    builder: UsageFactsBuilder,
    onEntry: (entry: UsageEntry) => void,
) {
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
            const entry = toEntry(item);
            builder.add(entry);
            onEntry(entry);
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
        progressBarSuffix: item.progressBarSuffix?.S,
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
                ProjectionExpression: '#id, #name, #category, #counts, #unit',
                ExpressionAttributeNames: {
                    '#id': 'id',
                    '#name': 'name',
                    '#category': 'category',
                    '#counts': 'counts',
                    '#unit': 'progressBarSuffix',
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
                unit: item.progressBarSuffix?.S,
                size: Math.max(
                    0,
                    ...Object.values(item.counts?.M ?? {}).map((count) => Number(count.N ?? 0)),
                ),
                counts: Object.fromEntries(Object.keys(item.counts?.M ?? {}).map((c) => [c, 1])),
            });
        }
        startKey = output.LastEvaluatedKey;
    } while (startKey);
    return requirements;
}
