'use strict';

import {
    listBannersRequestSchema,
    ListBannersResponse,
} from '@jackstenglein/chess-dojo-common/src/banner/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    errToApiGatewayProxyResultV2,
    parseEvent,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { listAllBanners, requireAdmin } from './database';

/**
 * Lists banners, newest start first. Members get the banners that are on and not over;
 * the frontend picks the ones for their tier and the current time. Admins passing
 * all=true get every banner, including hidden and ended ones.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const request = parseEvent(event, listBannersRequestSchema);
        if (request.all) {
            await requireAdmin(requireUserInfo(event).username);
            const response: ListBannersResponse = { banners: await listAllBanners() };
            return success(response);
        }

        const now = Date.now();
        const banners = (await listAllBanners()).filter(
            (b) => b.enabled && Date.parse(b.endsAt) > now,
        );
        const response: ListBannersResponse = { banners };
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
