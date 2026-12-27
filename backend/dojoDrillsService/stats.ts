import { QueryCommand, QueryCommandOutput } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { getDojoDrillsStatsSchema } from '@jackstenglein/chess-dojo-common/src/dojoDrills/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseEvent,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { dynamo, getUser } from '../directoryService/database';
import { dojoDrillsEventsTable } from './events';
import { buildStats, EventRow, lastDays } from './statsCore';

/** Reads every event saved on one UTC day. */
async function eventsOn(day: string): Promise<EventRow[]> {
    const rows: EventRow[] = [];
    let startKey: QueryCommandOutput['LastEvaluatedKey'];
    do {
        const output: QueryCommandOutput = await dynamo.send(
            new QueryCommand({
                TableName: dojoDrillsEventsTable,
                KeyConditionExpression: '#day = :day',
                ExpressionAttributeNames: { '#day': 'day' },
                ExpressionAttributeValues: { ':day': { S: day } },
                ExclusiveStartKey: startKey,
            }),
        );
        for (const item of output.Items ?? []) rows.push(unmarshall(item) as EventRow);
        startKey = output.LastEvaluatedKey;
    } while (startKey);
    return rows;
}

/**
 * Handles GET /admin/dojo-drills/stats?days=30. Returns the usage of Dojo Drills. Admins only.
 * @param event The API Gateway proxy event.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const { days } = parseEvent(event, getDojoDrillsStatsSchema);
        const user = await getUser(username);
        if (!user.isAdmin) {
            throw new ApiError({
                statusCode: 403,
                publicMessage: 'You must be an admin to see the usage of Dojo Drills',
            });
        }
        const now = new Date();
        const rows = (await Promise.all(lastDays(days, now).map(eventsOn))).flat();
        return success(buildStats(rows, days, now));
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
