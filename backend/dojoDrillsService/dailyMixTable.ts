import {
    AttributeValue,
    GetItemCommand,
    QueryCommand,
    QueryCommandInput,
    QueryCommandOutput,
} from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { GetDailyMixSetRequest } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { dynamo } from '../directoryService/database';

/**
 * The name of the DynamoDB table of Daily Mix. It holds four kinds of item:
 *
 * - `SETS` / `<date>`: the three sets of a day, made the first time someone opens one of them.
 * - `USER#<username>` / `<date>#<level>`: a member's answers to a set. The index `bySet`
 *   (setKey = `<date>#<level>`) lists everyone's.
 * - `ACTIVITY#<username>` / `last`: the sets the member last did in a row, which are one entry in
 *   the activity feed.
 * - `COMMENTS#<date>#<level>` / `<id>`: a comment on a set, with its reactions.
 */
export const dailyMixTable = `${process.env.stage}-dojo-daily-mix`;
export const setKeyOf = ({ date, level }: GetDailyMixSetRequest) => `${date}#${level}`;
export const entryKey = (username: string, set: GetDailyMixSetRequest) => ({
    pk: { S: `USER#${username}` },
    sk: { S: setKeyOf(set) },
});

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
