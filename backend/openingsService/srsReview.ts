'use strict';

import { GetItemCommand, PutItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import { OpeningSrsReviewSchema } from '@jackstenglein/chess-dojo-common/src/openings/api';
import {
    OpeningSrsCardSchema,
    srsPartitionKey,
} from '@jackstenglein/chess-dojo-common/src/openings/database';
import { defaultSrsModule } from '@jackstenglein/chess-dojo-common/src/openings/srs';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseBody,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { requireEditable } from './access';
import { dynamo, fetchRepertoireMetadata, srsTable, toApiRepertoire } from './database';

/**
 * Records SRS review outcomes via the swappable SM-2 module.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        const request = parseBody(event, OpeningSrsReviewSchema);
        const now = new Date();
        const updated = [];

        for (const item of request.items) {
            const stored = await fetchRepertoireMetadata(item.repertoireOwner, item.repertoireId);
            if (!stored) {
                throw new ApiError({ statusCode: 404, publicMessage: 'Repertoire not found' });
            }
            requireEditable(toApiRepertoire(stored, stored.pgn ?? ''), username);

            const pk = srsPartitionKey(item.repertoireOwner, item.repertoireId);
            const existing = await dynamo.send(
                new GetItemCommand({
                    TableName: srsTable,
                    Key: { pk: { S: pk }, fen: { S: item.fen } },
                }),
            );

            const card = existing.Item
                ? OpeningSrsCardSchema.parse(unmarshall(existing.Item))
                : defaultSrsModule.createCard({ pk, fen: item.fen, now });

            const next = defaultSrsModule.schedule(card, item.rating, now);
            await dynamo.send(
                new PutItemCommand({
                    TableName: srsTable,
                    Item: marshall(next, { removeUndefinedValues: true }),
                }),
            );
            updated.push({
                ...next,
                repertoireOwner: item.repertoireOwner,
                repertoireId: item.repertoireId,
            });
        }

        return success({ cards: updated });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
