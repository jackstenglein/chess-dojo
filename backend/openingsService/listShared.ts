'use strict';

import { OpeningRepertoireListResponse } from '@jackstenglein/chess-dojo-common/src/openings/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    errToApiGatewayProxyResultV2,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { fetchRepertoire, listSharesForUser, toSummary } from './database';

/**
 * Lists repertoires shared with the caller (Viewer/Editor) via the shares index.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        const shares = await listSharesForUser(username);

        const repertoires = [];
        for (const share of shares) {
            const repertoire = await fetchRepertoire(share.owner, share.repertoireId);
            if (repertoire) {
                repertoires.push(toSummary(repertoire));
            }
        }

        const response: OpeningRepertoireListResponse = { repertoires };
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
