import {
    AttributeValue,
    ConditionalCheckFailedException,
    GetItemCommand,
    PutItemCommand,
    QueryCommand,
    QueryCommandInput,
    QueryCommandOutput,
    UpdateItemCommand,
} from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import {
    answerDailyMixSchema,
    checkDailyMixSchema,
    DAILY_MIX_LEVELS,
    DAILY_MIX_SIZE,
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
import {
    buildHistory,
    buildLeaderboard,
    drawSets,
    judge,
    StoredAnswer,
    StoredEntry,
    StoredPuzzle,
    StoredSets,
    viewSet,
} from './dailyMixCore';

/**
 * The name of the DynamoDB table of Daily Mix. It holds two kinds of item:
 *
 * - `SETS` / `<date>`: the three sets of a day, made the first time someone opens one of them.
 * - `USER#<username>` / `<date>#<level>`: a member's answers to a set. The index `bySet`
 *   (setKey = `<date>#<level>`) lists everyone's.
 */
const dailyMixTable = `${process.env.stage}-dojo-daily-mix`;
const SETS = 'SETS';
const setKeyOf = ({ date, level }: GetDailyMixSetRequest) => `${date}#${level}`;
const entryKey = (username: string, set: GetDailyMixSetRequest) => ({
    pk: { S: `USER#${username}` },
    sk: { S: setKeyOf(set) },
});

async function get<T>(key: Record<string, AttributeValue>): Promise<T | undefined> {
    const output = await dynamo.send(
        new GetItemCommand({ TableName: dailyMixTable, Key: key, ConsistentRead: true }),
    );
    return output.Item && (unmarshall(output.Item) as T);
}

async function query<T>(input: Omit<QueryCommandInput, 'TableName'>): Promise<T[]> {
    const items: T[] = [];
    let startKey: QueryCommandOutput['LastEvaluatedKey'];
    do {
        const output: QueryCommandOutput = await dynamo.send(
            new QueryCommand({ ...input, TableName: dailyMixTable, ExclusiveStartKey: startKey }),
        );
        for (const item of output.Items ?? []) items.push(unmarshall(item) as T);
        startKey = output.LastEvaluatedKey;
    } while (startKey);
    return items;
}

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
 * Handles GET /dojo-drills/daily-mix. Returns everything the calling member has done in Daily Mix.
 * @param event The API Gateway proxy event.
 */
export const historyHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const entries = await query<StoredEntry>({
            KeyConditionExpression: 'pk = :pk',
            ExpressionAttributeValues: { ':pk': { S: `USER#${username}` } },
        });
        return success(buildHistory(entries));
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
        const { index, move, ms, ...set } = parseBody(event, answerDailyMixSchema);
        const [puzzles, user] = await Promise.all([getPuzzles(set), getUser(username)]);
        const puzzle = puzzles[index];
        const correct = judgeLegal(puzzle, move);
        const answer: StoredAnswer = { move, correct, ms, kind: puzzle.kind };
        const key = entryKey(username, set);
        let mine: StoredEntry | undefined;
        try {
            const output = await dynamo.send(
                new UpdateItemCommand({
                    TableName: dailyMixTable,
                    Key: key,
                    UpdateExpression:
                        'SET answers = list_append(if_not_exists(answers, :none), :answer), username = :username, displayName = :name, cohort = :cohort, #date = :date, #level = :level, setKey = :set, updatedAt = :now',
                    // Puzzles are answered in order, each one once.
                    ConditionExpression:
                        index === 0 ? 'attribute_not_exists(answers)' : 'size(answers) = :index',
                    ExpressionAttributeNames: { '#date': 'date', '#level': 'level' },
                    ExpressionAttributeValues: marshall({
                        ':none': [],
                        ':answer': [answer],
                        ':username': username,
                        ':name': user.displayName || username,
                        ':cohort': user.dojoCohort || '',
                        ':date': set.date,
                        ':level': set.level,
                        ':set': setKeyOf(set),
                        ':now': new Date().toISOString(),
                        ...(index > 0 && { ':index': index }),
                    }),
                    ReturnValues: 'ALL_NEW',
                }),
            );
            mine = output.Attributes && (unmarshall(output.Attributes) as StoredEntry);
        } catch (err) {
            if (!(err instanceof ConditionalCheckFailedException)) throw err;
            // Already answered, for example in another tab: what is saved counts.
            mine = await get<StoredEntry>(key);
        }
        return success(await view(set, puzzles, mine));
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * Handles POST /public/dojo-drills/daily-mix/check, for people who are not signed in. Judges
 * their moves so far and saves nothing. No moves at all returns the set to start on.
 * @param event The API Gateway proxy event.
 * @returns The set as setHandler returns it.
 */
export const checkHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { answers, ...set } = parseBody(event, checkDailyMixSchema);
        const puzzles = await getPuzzles(set);
        const judged = answers.map(({ move, ms }, i) => ({
            move,
            ms,
            correct: judgeLegal(puzzles[i], move),
            kind: puzzles[i].kind,
        }));
        return success(await view(set, puzzles, { answers: judged }));
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * Handles GET /public/dojo-drills/daily-mix/leaderboard/{date}. Returns the best scores of a day.
 * @param event The API Gateway proxy event.
 */
export const leaderboardHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { date } = parsePathParameters(event, getDailyMixLeaderboardSchema);
        const entries = await Promise.all(
            DAILY_MIX_LEVELS.map((level) => getEntries({ date, level })),
        );
        return success({ leaders: buildLeaderboard(entries.flat()) });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
