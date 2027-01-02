'use strict';

import { unmarshall } from '@aws-sdk/util-dynamodb';
import {
    OpeningRepertoireResponse,
    ShareOpeningRepertoireSchema,
} from '@jackstenglein/chess-dojo-common/src/openings/api';
import { canManageInvites } from '@jackstenglein/chess-dojo-common/src/openings/entitlements';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseEvent,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { UpdateItemBuilder, attributeExists } from '../directoryService/database';
import { colorCapFor, loadEntitlementUser, requireOwner } from './access';
import {
    dynamo,
    fetchRepertoire,
    parseStoredRepertoire,
    repertoiresTable,
    sumColorMoveCount,
    toApiRepertoire,
} from './database';
import { syncShareIndex } from './shareIndex';

/**
 * Sets the Viewer/Editor access map. Owner + Core+ only.
 * Free owners get 403 (existing Editors remain after downgrade; new invites blocked).
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        const request = parseEvent(event, ShareOpeningRepertoireSchema);

        const existing = await fetchRepertoire(request.owner, request.id, { migrate: true });
        if (!existing) {
            throw new ApiError({
                statusCode: 404,
                publicMessage: 'Repertoire not found',
            });
        }
        requireOwner(existing, username);

        const ownerUser = await loadEntitlementUser(request.owner);
        if (!canManageInvites(ownerUser)) {
            throw new ApiError({
                statusCode: 403,
                publicMessage: 'Sharing invites requires a Core subscription',
            });
        }

        if (request.access[request.owner]) {
            throw new ApiError({
                statusCode: 400,
                publicMessage: 'Owner must not appear in the access map',
            });
        }

        const updatedAt = new Date().toISOString();
        const result = await dynamo.send(
            new UpdateItemBuilder()
                .key('owner', request.owner)
                .key('id', request.id)
                .set('access', request.access)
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
        await syncShareIndex(existing, request.access);

        const colorMoveCount = await sumColorMoveCount(request.owner, repertoire.color);
        const response: OpeningRepertoireResponse = {
            repertoire,
            accessRole: 'OWNER',
            moveCount: repertoire.moveCount,
            colorMoveCount,
            colorCap: colorCapFor(ownerUser),
        };
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
