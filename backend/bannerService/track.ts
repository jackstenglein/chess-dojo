'use strict';

import { trackBannersRequestSchema } from '@jackstenglein/chess-dojo-common/src/banner/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    errToApiGatewayProxyResultV2,
    parseBody,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { listAllBanners, recordBannerEvents } from './database';

/**
 * Records that the calling member saw, clicked or closed banners. Each member counts
 * once per banner and event. Ids of unknown banners are ignored.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        const request = parseBody(event, trackBannersRequestSchema);

        const known = new Set((await listAllBanners()).map((b) => b.id));
        const bannerIds = [...new Set(request.bannerIds)].filter((id) => known.has(id));
        const counted = await recordBannerEvents(username, false, request.event, bannerIds);
        return success({ counted });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
