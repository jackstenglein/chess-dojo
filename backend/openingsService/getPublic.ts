'use strict';

import {
    OpeningRepertoireSchema,
    OpeningVisibility,
} from '@jackstenglein/chess-dojo-common/src/openings/database';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parsePathParameters,
    success,
} from '../directoryService/api';
import { fetchRepertoire } from './database';

const getPublicPathSchema = OpeningRepertoireSchema.pick({ owner: true, id: true });

/**
 * Public get: returns the repertoire only when visibility is public; otherwise 404.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { owner, id } = parsePathParameters(event, getPublicPathSchema);
        const repertoire = await fetchRepertoire(owner, id);

        if (!repertoire || repertoire.visibility !== OpeningVisibility.public) {
            throw new ApiError({
                statusCode: 404,
                publicMessage: 'Repertoire not found',
            });
        }

        return success({
            repertoire,
            moveCount: repertoire.moveCount,
        });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
