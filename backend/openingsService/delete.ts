'use strict';

import { DeleteItemCommand } from '@aws-sdk/client-dynamodb';
import { OpeningRepertoireSchema } from '@jackstenglein/chess-dojo-common/src/openings/database';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parsePathParameters,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { requireOwner } from './access';
import { dynamo, fetchRepertoire, repertoiresTable } from './database';
import { deleteRepertoirePgn } from './pgnStorage';
import { deleteAllShareRows } from './shareIndex';

const deletePathSchema = OpeningRepertoireSchema.pick({ owner: true, id: true });

/**
 * Deletes a repertoire. Owner only. Cleans up openings-shares index rows.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        const { owner, id } = parsePathParameters(event, deletePathSchema);

        const repertoire = await fetchRepertoire(owner, id);
        if (!repertoire) {
            throw new ApiError({
                statusCode: 404,
                publicMessage: 'Repertoire not found',
            });
        }
        requireOwner(repertoire, username);

        await dynamo.send(
            new DeleteItemCommand({
                TableName: repertoiresTable,
                Key: {
                    owner: { S: owner },
                    id: { S: id },
                },
            }),
        );
        await deleteAllShareRows(repertoire);
        await deleteRepertoirePgn(owner, id);

        return success({ repertoire });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
