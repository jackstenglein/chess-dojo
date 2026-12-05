'use strict';

import { Banner, ListBannersResponse } from '@jackstenglein/chess-dojo-common/src/banner/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { errToApiGatewayProxyResultV2, success } from '../directoryService/api';
import { listAllBanners } from './database';

/**
 * Lists the banners shown to visitors who are not signed in: those that are on, marked
 * for visitors and not over, newest start first. Needs no sign-in. The frontend picks
 * the ones live at the current time. Who last edited a banner is left out.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const now = Date.now();
        const banners: Banner[] = (await listAllBanners())
            .filter((b) => b.enabled && b.showToVisitors && Date.parse(b.endsAt) > now)
            .map((b) => ({ ...b, updatedBy: '' }));
        const response: ListBannersResponse = { banners };
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
