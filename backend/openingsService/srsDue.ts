'use strict';

import { QueryCommand, QueryCommandOutput } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { OpeningSrsCardSchema, srsPartitionKey } from '@jackstenglein/chess-dojo-common/src/openings/database';
import { defaultSrsModule } from '@jackstenglein/chess-dojo-common/src/openings/srs';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    errToApiGatewayProxyResultV2,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { dynamo, listOwnedRepertoires, srsTable } from './database';

/**
 * Lists due SRS cards across the caller's active repertoires.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        const repertoires = (await listOwnedRepertoires(username)).filter((r) => r.active);
        const cards = [];

        for (const rep of repertoires) {
            const pk = srsPartitionKey(rep.owner, rep.id);
            let startKey: Record<string, unknown> | undefined;
            do {
                const output: QueryCommandOutput = await dynamo.send(
                    new QueryCommand({
                        TableName: srsTable,
                        KeyConditionExpression: 'pk = :pk',
                        ExpressionAttributeValues: { ':pk': { S: pk } },
                        ExclusiveStartKey: startKey,
                    }),
                );
                for (const item of output.Items ?? []) {
                    const card = OpeningSrsCardSchema.parse(unmarshall(item));
                    cards.push({
                        ...card,
                        repertoireOwner: rep.owner,
                        repertoireId: rep.id,
                        repertoireName: rep.name,
                        color: rep.color,
                    });
                }
                startKey = output.LastEvaluatedKey;
            } while (startKey);
        }

        const due = defaultSrsModule.getDue(cards);
        return success({ cards: due });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
