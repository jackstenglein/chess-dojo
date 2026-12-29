import {
    ConditionalCheckFailedException,
    DeleteItemCommand,
    PutItemCommand,
    UpdateItemCommand,
} from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import {
    answerDailyMixSchema,
    checkDailyMixSchema,
    DAILY_MIX_LEVELS,
    DAILY_MIX_SIZE,
    DailyMixLeaderboard,
    DailyMixLifetimeLeaderboard,
    getDailyMixLeaderboardSchema,
    GetDailyMixSetRequest,
    getDailyMixSetSchema,
    isDailyMixDate,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseBody,
    parsePathParameters,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { dynamo, getUser } from '../directoryService/database';
import { logActivity } from './dailyMixActivity';
import {
    applyLimit,
    buildHistory,
    buildLeaderboards,
    buildLifetime,
    dayResults,
    DayResults,
    drawSets,
    judge,
    KindRatings,
    rateKinds,
    ratingsUpdatedAt,
    StoredAnswer,
    StoredEntry,
    StoredPuzzle,
    StoredSets,
    viewSet,
} from './dailyMixCore';
import { dailyMixTable, entryKey, get, query, setKeyOf, visitorUsername } from './dailyMixTable';

const SETS = 'SETS';

/** How long after its day a set is taken to have had nearly all of its players. */
const SETTLED_MS = 7 * 24 * 60 * 60 * 1000;

/** Returns the sets of a day. The first time, they are drawn and saved, so everyone gets the same. */
async function getSets(date: string): Promise<StoredSets> {
    const key = { pk: { S: SETS }, sk: { S: date } };
    const saved = await get<{ sets: StoredSets }>(key);
    if (saved) return saved.sets;

    const others = await query<{ sets: StoredSets }>({
        KeyConditionExpression: 'pk = :pk',
        ExpressionAttributeValues: { ':pk': { S: SETS } },
    });
    const used = others.flatMap((o) => Object.values(o.sets).flatMap((s) => s.map((p) => p.id)));
    const sets = drawSets(new Set(used));
    try {
        await dynamo.send(
            new PutItemCommand({
                TableName: dailyMixTable,
                Item: { ...key, ...marshall({ sets, createdAt: new Date().toISOString() }) },
                ConditionExpression: 'attribute_not_exists(pk)',
            }),
        );
        return sets;
    } catch (err) {
        if (!(err instanceof ConditionalCheckFailedException)) throw err;
        // Someone else opened the day at the same moment: theirs counts.
        const theirs = await get<{ sets: StoredSets }>(key);
        if (!theirs) throw err;
        return theirs.sets;
    }
}

/** Returns the puzzles of a set, or throws a 404 error if the day has none. */
async function getPuzzles({ date, level }: GetDailyMixSetRequest): Promise<StoredPuzzle[]> {
    if (!isDailyMixDate(date, new Date())) {
        throw new ApiError({ statusCode: 404, publicMessage: `There is no Daily Mix for ${date}` });
    }
    return (await getSets(date))[level];
}

/** Returns everyone's entries for a set. */
function getEntries(set: GetDailyMixSetRequest): Promise<StoredEntry[]> {
    return query<StoredEntry>({
        IndexName: 'bySet',
        KeyConditionExpression: 'setKey = :set',
        ExpressionAttributeValues: { ':set': { S: setKeyOf(set) } },
    });
}

/** Judges a move, or throws a 400 error if it is not legal. */
function judgeLegal(puzzle: StoredPuzzle, move: string): boolean {
    const correct = judge(puzzle, move);
    if (correct === null) {
        throw new ApiError({ statusCode: 400, publicMessage: `${move} is not a legal move` });
    }
    return correct;
}

/** Returns a set as the player may see it. */
async function view(
    set: GetDailyMixSetRequest,
    puzzles: StoredPuzzle[],
    mine: StoredEntry | Pick<StoredEntry, 'answers'> | undefined,
) {
    const finished = (mine?.answers.length ?? 0) >= DAILY_MIX_SIZE;
    return viewSet(set, puzzles, mine, finished ? await getEntries(set) : []);
}

/**
 * Returns what the halves of a member's finished sets were worth. They move while others play the
 * set, so they are worked out each time for the first week, and saved after that.
 */
async function getKindRatings(entries: StoredEntry[]): Promise<KindRatings[]> {
    const finished = entries.filter((e) => e.answers.length >= DAILY_MIX_SIZE);
    try {
        return await Promise.all(
            finished.map(async (entry) => {
                if (entry.kindRatings) return entry.kindRatings;
                const [sets, everyone] = await Promise.all([
                    getSets(entry.date),
                    getEntries(entry),
                ]);
                const ratings = rateKinds(entry, sets[entry.level], everyone);
                if (Date.now() - Date.parse(entry.date) > SETTLED_MS) {
                    await saveKindRatings(entry, ratings);
                }
                return ratings;
            }),
        );
    } catch (err) {
        // The rest of the history is worth showing without them.
        console.error('Failed to rate Daily Mix halves: ', err);
        return [];
    }
}

async function saveKindRatings(entry: StoredEntry, ratings: KindRatings) {
    await dynamo.send(
        new UpdateItemCommand({
            TableName: dailyMixTable,
            Key: entryKey(entry.username, entry),
            UpdateExpression: 'SET kindRatings = :ratings',
            ConditionExpression: 'attribute_exists(pk)',
            ExpressionAttributeValues: marshall({ ':ratings': ratings }),
        }),
    );
}

/**
 * Handles GET /dojo-drills/daily-mix. Returns everything the calling member has done in Daily Mix.
 * @param event The API Gateway proxy event.
 */
export const historyHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const entries = await query<StoredEntry>({
            KeyConditionExpression: 'pk = :pk',
            ExpressionAttributeValues: { ':pk': { S: `USER#${username}` } },
            // A set that was just finished has to be in it.
            ConsistentRead: true,
        });
        return success(buildHistory(entries, await getKindRatings(entries)));
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * Handles GET /dojo-drills/daily-mix/{date}/{level}. Returns a set with the member's answers and,
 * once it is finished, the solutions and everyone's results.
 * @param event The API Gateway proxy event.
 */
export const setHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const set = parsePathParameters(event, getDailyMixSetSchema);
        const [puzzles, mine] = await Promise.all([
            getPuzzles(set),
            get<StoredEntry>(entryKey(username, set)),
        ]);
        return success(await view(set, puzzles, mine));
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * Handles POST /dojo-drills/daily-mix/answers. Saves the member's move for the next puzzle of a
 * set. The first answer to a puzzle counts: sending another one changes nothing.
 * @param event The API Gateway proxy event.
 * @returns The set, with the new answer.
 */
export const answerHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const { index, move, ms, timezone, visitorId, ...set } = parseBody(
            event,
            answerDailyMixSchema,
        );
        const key = entryKey(username, set);
        const [puzzles, user, before] = await Promise.all([
            getPuzzles(set),
            getUser(username),
            get<StoredEntry>(key),
        ]);
        const puzzle = puzzles[index];
        const correct = judgeLegal(puzzle, move);
        const answer: StoredAnswer = { move, correct, ms, kind: puzzle.kind };
        // Usually only this answer. If it ends the set's time, also the puzzles that are left.
        const answers = applyLimit([...(before?.answers.slice(0, index) ?? []), answer], puzzles);
        const finished = answers.length >= DAILY_MIX_SIZE;
        const now = new Date().toISOString();
        let mine: StoredEntry | undefined;
        try {
            const output = await dynamo.send(
                new UpdateItemCommand({
                    TableName: dailyMixTable,
                    Key: key,
                    UpdateExpression:
                        'SET answers = list_append(if_not_exists(answers, :none), :answer), username = :username, displayName = :name, cohort = :cohort, #date = :date, #level = :level, setKey = :set, updatedAt = :now' +
                        (finished ? ', finishedAt = :now' : '') +
                        (finished && timezone ? ', #timezone = :timezone' : ''),
                    // Puzzles are answered in order, each one once.
                    ConditionExpression:
                        index === 0 ? 'attribute_not_exists(answers)' : 'size(answers) = :index',
                    ExpressionAttributeNames: {
                        '#date': 'date',
                        '#level': 'level',
                        ...(finished && timezone && { '#timezone': 'timezone' }),
                    },
                    ExpressionAttributeValues: marshall({
                        ':none': [],
                        ':answer': answers.slice(index),
                        ':username': username,
                        ':name': user.displayName || username,
                        ':cohort': user.dojoCohort || '',
                        ':date': set.date,
                        ':level': set.level,
                        ':set': setKeyOf(set),
                        ':now': now,
                        ...(finished && timezone && { ':timezone': timezone }),
                        ...(index > 0 && { ':index': index }),
                    }),
                    ReturnValues: 'ALL_NEW',
                }),
            );
            mine = output.Attributes && (unmarshall(output.Attributes) as StoredEntry);
            // Only the answer that finishes the set gets here with all of them.
            if (mine && mine.answers.length >= DAILY_MIX_SIZE) {
                await forgetResults(set.date);
                await logActivity(user, mine).catch((err: unknown) =>
                    console.error('Failed to log Daily Mix activity: ', err),
                );
            }
        } catch (err) {
            if (!(err instanceof ConditionalCheckFailedException)) throw err;
            // Already answered, for example in another tab: what is saved counts.
            mine = await get<StoredEntry>(key);
        }
        if (visitorId) {
            await dynamo.send(
                new DeleteItemCommand({
                    TableName: dailyMixTable,
                    Key: entryKey(visitorUsername(visitorId), set),
                }),
            );
        }
        return success(await view(set, puzzles, mine));
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

const RESULTS = 'RESULTS';

/**
 * Has the results of an old day worked out again, as there is a new one. Those of the latest days
 * are anyway, each time that their ratings are updated.
 */
async function forgetResults(date: string) {
    if (Date.now() - Date.parse(date) <= SETTLED_MS) return;
    await dynamo
        .send(
            new DeleteItemCommand({
                TableName: dailyMixTable,
                Key: { pk: { S: RESULTS }, sk: { S: date } },
            }),
        )
        .catch((err: unknown) => console.error('Failed to forget Daily Mix results: ', err));
}

/** Saves something that can be worked out again, so it does not matter if it fails. */
async function saveCopy(key: { pk: string; sk: string }, copy: object) {
    try {
        const Item = marshall({ ...key, ...copy }, { removeUndefinedValues: true });
        await dynamo.send(new PutItemCommand({ TableName: dailyMixTable, Item }));
    } catch (err) {
        console.error(`Failed to save Daily Mix ${key.pk}: `, err);
    }
}

/** Returns the finished sets of every day, oldest day first. */
async function getResults(now: Date): Promise<DayResults[]> {
    const [days, copies] = await Promise.all([
        query<{ sk: string; sets: StoredSets }>({
            KeyConditionExpression: 'pk = :pk',
            ExpressionAttributeValues: { ':pk': { S: SETS } },
        }),
        query<{ sk: string; at: string; results: DayResults }>({
            KeyConditionExpression: 'pk = :pk',
            ExpressionAttributeValues: { ':pk': { S: RESULTS } },
        }),
    ]);
    const all: DayResults[] = [];
    // One day after the other, as there can be many the first time.
    for (const { sk: date, sets } of days) {
        const copy = copies.find((c) => c.sk === date);
        const updated = Math.min(
            ratingsUpdatedAt(date, now).getTime(),
            Date.parse(date) + SETTLED_MS,
        );
        if (copy && Date.parse(copy.at) >= updated) {
            all.push(copy.results);
            continue;
        }
        const entries = await Promise.all(
            DAILY_MIX_LEVELS.map((level) => getEntries({ date, level })),
        );
        const results = dayResults(buildLeaderboards(entries.flat(), sets, now));
        await saveCopy({ pk: RESULTS, sk: date }, { at: now.toISOString(), results });
        all.push(results);
    }
    return all;
}

/**
 * Handles GET /public/dojo-drills/daily-mix/leaderboard/lifetime. Returns the best over all days.
 * It is worked out at most once an hour, as the ratings of today are.
 */
export const lifetimeHandler: APIGatewayProxyHandlerV2 = async () => {
    try {
        const now = new Date();
        const key = { pk: 'LIFETIME', sk: 'all' };
        const copy = await get<DailyMixLifetimeLeaderboard & { at: string }>(marshall(key));
        if (copy && copy.at.slice(0, 13) === now.toISOString().slice(0, 13)) {
            return success({ leaders: copy.leaders });
        }
        const leaders = buildLifetime(await getResults(now));
        await saveCopy(key, { at: now.toISOString(), leaders });
        return success({ leaders });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * Saves a visitor's finished set for the leaderboard.
 * @returns What is saved, which is the first result if they have finished the set before.
 */
async function saveVisitor(entry: StoredEntry): Promise<StoredEntry> {
    const key = entryKey(entry.username, entry);
    try {
        await dynamo.send(
            new PutItemCommand({
                TableName: dailyMixTable,
                Item: {
                    ...key,
                    ...marshall(
                        { ...entry, setKey: setKeyOf(entry) },
                        { removeUndefinedValues: true },
                    ),
                },
                ConditionExpression: 'attribute_not_exists(pk)',
            }),
        );
        await forgetResults(entry.date);
        return entry;
    } catch (err) {
        if (!(err instanceof ConditionalCheckFailedException)) throw err;
        return (await get<StoredEntry>(key)) ?? entry;
    }
}

/**
 * Handles POST /public/dojo-drills/daily-mix/check, for people who are not signed in. Judges
 * their moves so far, and saves them once the set is finished, if the visitor has a name for the
 * leaderboard. No moves at all returns the set to start on.
 * @param event The API Gateway proxy event.
 * @returns The set as setHandler returns it.
 */
export const checkHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { answers, visitor, timezone, ...set } = parseBody(event, checkDailyMixSchema);
        const puzzles = await getPuzzles(set);
        const judged = answers.map(({ move, ms }, i) => ({
            move,
            ms,
            correct: judgeLegal(puzzles[i], move),
            kind: puzzles[i].kind,
        }));
        const mine = { answers: applyLimit(judged, puzzles) };
        if (!visitor || mine.answers.length < DAILY_MIX_SIZE) {
            return success(await view(set, puzzles, mine));
        }
        const now = new Date().toISOString();
        const saved = await saveVisitor({
            ...set,
            ...mine,
            username: visitorUsername(visitor.id),
            displayName: visitor.name,
            cohort: '',
            visitor: true,
            timezone,
            updatedAt: now,
            finishedAt: now,
        });
        return success(await view(set, puzzles, saved));
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * Handles GET /public/dojo-drills/daily-mix/leaderboard/{date}. Returns the best scores of a day,
 * for each set and over all three.
 * @param event The API Gateway proxy event.
 */
export const leaderboardHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { date } = parsePathParameters(event, getDailyMixLeaderboardSchema);
        const [saved, ...entries] = await Promise.all([
            get<{ sets: StoredSets }>({ pk: { S: SETS }, sk: { S: date } }),
            ...DAILY_MIX_LEVELS.map((level) => getEntries({ date, level })),
        ]);
        // Without sets, nobody has opened the day yet.
        const none: DailyMixLeaderboard = { leaders: [], sets: { easy: [], medium: [], hard: [] } };
        return success(saved ? buildLeaderboards(entries.flat(), saved.sets) : none);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
