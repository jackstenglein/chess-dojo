'use strict';

import {
    getSubscriptionTier,
    SubscriptionTier,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    isWhatsNewCardForTier,
    listWhatsNewCardsRequestSchema,
} from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    errToApiGatewayProxyResultV2,
    getUserInfo,
    parseEvent,
    success,
} from '../directoryService/api';
import { getUser } from '../directoryService/database';
import { listAllCards, requireAdmin } from './database';

/** The max number of active cards returned to members. */
const MEMBER_LIMIT = 20;

/**
 * Lists What's New cards, newest first. Members get only the active cards meant for their
 * subscription tier (all, free or paid, and which paid tiers). Admins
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

        const tier = await getCallerTier(getUserInfo(event).username);
        const cards = (await listAllCards())
            .filter((c) => c.active && isWhatsNewCardForTier(c, tier))
            .slice(0, MEMBER_LIMIT);
        return success({ cards });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/** Returns the caller's subscription tier, treating unknown callers as free. */
async function getCallerTier(username: string): Promise<SubscriptionTier> {
    if (!username) {
        return SubscriptionTier.Free;
    }
    try {
        return getSubscriptionTier(await getUser(username));
    } catch {
        return SubscriptionTier.Free;
    }
}
