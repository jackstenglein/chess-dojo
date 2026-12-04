'use strict';

import { listWhatsNewCardsRequestSchema } from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    errToApiGatewayProxyResultV2,
    getUserInfo,
    parseEvent,
    success,
} from '../directoryService/api';
import { listAllCards, requireAdmin } from './database';

/** The max number of active cards returned to members. */
const MEMBER_LIMIT = 20;

/**
 * Lists What's New cards, newest first. Members get only active cards. Admins
 * passing includeInactive=true get every card.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const request = parseEvent(event, listWhatsNewCardsRequestSchema);

        if (request.includeInactive) {
            await requireAdmin(getUserInfo(event).username);
            return success({ cards: await listAllCards() });
        }

        const cards = (await listAllCards()).filter((c) => c.active).slice(0, MEMBER_LIMIT);
        return success({ cards });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
