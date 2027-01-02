'use strict';

import { unmarshall } from '@aws-sdk/util-dynamodb';
import {
    OpeningRepertoireResponse,
    UpdateIgnoredGapsSchema,
} from '@jackstenglein/chess-dojo-common/src/openings/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import * as z from 'zod';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseEvent,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { UpdateItemBuilder, attributeExists } from '../directoryService/database';
import { colorCapFor, loadEntitlementUser, requireEditable } from './access';
import {
    dynamo,
    fetchRepertoire,
    parseStoredRepertoire,
    repertoiresTable,
    sumColorMoveCount,
    toApiRepertoire,
} from './database';

const requestSchema = UpdateIgnoredGapsSchema.and(
    z.object({
        owner: z.string().min(1),
        id: z.string().min(1),
    }),
);

/**
 * Adds/removes ignored coverage gap keys (`fen|san`). Persist until restored.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        const request = parseEvent(event, requestSchema);

        const existing = await fetchRepertoire(request.owner, request.id, { migrate: true });
        if (!existing) {
            throw new ApiError({ statusCode: 404, publicMessage: 'Repertoire not found' });
        }
        const accessRole = requireEditable(existing, username);

        const next = new Set(existing.ignoredGaps ?? []);
        for (const key of request.add ?? []) {
            next.add(key);
        }
        for (const key of request.remove ?? []) {
            next.delete(key);
        }

        const updatedAt = new Date().toISOString();
        const result = await dynamo.send(
            new UpdateItemBuilder()
                .key('owner', request.owner)
                .key('id', request.id)
                .set('ignoredGaps', [...next])
                .set('updatedAt', updatedAt)
                .condition(attributeExists('id'))
                .table(repertoiresTable)
                .return('ALL_NEW')
                .build(),
        );

        const repertoire = toApiRepertoire(
            parseStoredRepertoire(unmarshall(result.Attributes!)),
            existing.pgn,
        );
        const ownerUser = await loadEntitlementUser(request.owner);
        const colorMoveCount = await sumColorMoveCount(request.owner, repertoire.color);
        const response: OpeningRepertoireResponse = {
            repertoire,
            accessRole,
            moveCount: repertoire.moveCount,
            colorMoveCount,
            colorCap: colorCapFor(ownerUser),
        };
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
