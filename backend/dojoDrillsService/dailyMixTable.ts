import {
    AttributeValue,
    GetItemCommand,
    QueryCommand,
    QueryCommandInput,
    QueryCommandOutput,
} from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { GetDailyMixSetRequest } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { createHash } from 'crypto';
import { dynamo } from '../directoryService/database';

/**
 * The name of the DynamoDB table of Daily Mix. It holds these kinds of item:
 *
 * - `SETS` / `<date>`: the three sets of a day, made the first time someone opens one of them.
 * - `USER#<username>` / `<date>#<level>`: a member's answers to a set. The index `bySet`
 *   (setKey = `<date>#<level>`) lists everyone's. Someone without an account has a username made from their
 *   secret id, and only their finished sets are saved.
 * - `ACTIVITY#<username>` / `last`: the sets the member last did in a row, which are one entry in
 *   the activity feed.
 * - `RESULTS` / `<date>`: every finished set of a day with its rating, for the lifetime leaderboard.
 * - `LIFETIME` / `all`: the lifetime leaderboard, as it was last worked out.
 * - `COMMENTS#<date>#<level>` / `<id>`: a comment on a set, with its reactions.
 */
export const dailyMixTable = `${process.env.stage}-dojo-daily-mix`;
export const setKeyOf = ({ date, level }: GetDailyMixSetRequest) => `${date}#${level}`;
export const entryKey = (username: string, set: GetDailyMixSetRequest) => ({
    pk: { S: `USER#${username}` },
    sk: { S: setKeyOf(set) },
});

/** Returns the username of someone without an account. It does not give away their secret id. */
export const visitorUsername = (id: string) =>
    `visitor-${createHash('sha256').update(id.toLowerCase()).digest('hex').slice(0, 24)}`;

export const activityKey = (username: string) => ({
    pk: { S: `ACTIVITY#${username}` },
    sk: { S: 'last' },
});

export async function get<T>(key: Record<string, AttributeValue>): Promise<T | undefined> {
    const output = await dynamo.send(
        new GetItemCommand({ TableName: dailyMixTable, Key: key, ConsistentRead: true }),
    );
    return output.Item && (unmarshall(output.Item) as T);
}

export async function query<T>(input: Omit<QueryCommandInput, 'TableName'>): Promise<T[]> {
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
