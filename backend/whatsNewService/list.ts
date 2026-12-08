'use strict';

import {
    getSubscriptionTier,
    SubscriptionTier,
    User,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    isWhatsNewCardForViewer,
    listWhatsNewCardsRequestSchema,
    ListWhatsNewCardsResponse,
} from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    errToApiGatewayProxyResultV2,
    getUserInfo,
    parseEvent,
    success,
} from '../directoryService/api';
import { getUser } from '../directoryService/database';
import { listAllCards, listAllStats, listViewerEvents, requireAdmin } from './database';

/** The max number of active cards returned to members. */
const MEMBER_LIMIT = 20;

/**
 * Lists What's New cards, pinned first and then newest first. Members get only the live
 * cards meant for them (tier, cohort, account age, and not hidden after a click), plus
 * which of those they have already viewed. Admins passing includeInactive=true get every
 * card and its view and click counts.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const request = parseEvent(event, listWhatsNewCardsRequestSchema);
        const username = getUserInfo(event).username;

        if (request.includeInactive) {
            await requireAdmin(username);
            const [cards, stats] = await Promise.all([listAllCards(), listAllStats()]);
            return success({ cards, stats } satisfies ListWhatsNewCardsResponse);
        }

        const [user, cards, events] = await Promise.all([
            getCaller(username),
            listAllCards(),
            username ? listViewerEvents(username).catch(() => undefined) : undefined,
        ]);
        const viewer = {
            tier: user ? getSubscriptionTier(user) : SubscriptionTier.Free,
            cohort: user?.dojoCohort,
            createdAt: user?.createdAt,
            clickedIds: events?.click ?? new Set<string>(),
        };
        const now = new Date().toISOString();
        const visible = cards
            .filter((c) => isWhatsNewCardForViewer(c, viewer, now))
            .slice(0, MEMBER_LIMIT);
        const viewedIds = visible.filter((c) => events?.view.has(c.id)).map((c) => c.id);
        return success({ cards: visible, viewedIds } satisfies ListWhatsNewCardsResponse);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/** Returns the caller, or undefined if they are unknown. Unknown callers are treated as free. */
async function getCaller(username: string): Promise<User | undefined> {
    if (!username) {
        return undefined;
    }
    try {
        return await getUser(username);
    } catch {
        return undefined;
    }
}
