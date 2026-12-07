'use strict';

import { trackPublicBannersRequestSchema } from '@jackstenglein/chess-dojo-common/src/banner/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { errToApiGatewayProxyResultV2, parseBody, success } from '../directoryService/api';
import { listAllBanners, recordBannerEvents } from './database';

/**
 * Records that a visitor who is not signed in saw, clicked or closed banners. Needs no
 * sign-in. The visitor is known by a random id their browser keeps, so each visitor
 * counts once per banner and event. Only banners shown to visitors are counted.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const request = parseBody(event, trackPublicBannersRequestSchema);

        const forVisitors = new Set(
            (await listAllBanners()).filter((b) => b.showToVisitors).map((b) => b.id),
        );
        const bannerIds = [...new Set(request.bannerIds)].filter((id) => forVisitors.has(id));
        const counted = await recordBannerEvents(
            `visitor#${request.visitorId}`,
            true,
            request.event,
            bannerIds,
        );
        return success({ counted });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
