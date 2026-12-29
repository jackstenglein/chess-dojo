import {
    LIVE_CLASS_COACHES_TYPE,
    LiveClassCoaches,
    setLiveClassCoachesRequestSchema,
} from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseBody,
    requireUserInfo,
    success,
} from '../../directoryService/api';
import { getUser, LIVE_CLASSES_TABLE, UpdateItemBuilder } from '../../directoryService/database';

/**
 * Sets the coaches of a live class, replacing any existing coaches. The caller must be
 * an admin.
 * @param event The event that triggered the request.
 * @returns The saved coaches.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: ', event);
        const userInfo = requireUserInfo(event);
        const user = await getUser(userInfo.username);
        if (!user.isAdmin) {
            throw new ApiError({
                statusCode: 403,
                publicMessage: `You must be an admin to perform this action`,
            });
        }

        const request = parseBody(event, setLiveClassCoachesRequestSchema);
        const item = await new UpdateItemBuilder<LiveClassCoaches>()
            .key('type', LIVE_CLASS_COACHES_TYPE)
            .key('id', request.classId)
            .set('coaches', request.coaches)
            .return('ALL_NEW')
            .table(LIVE_CLASSES_TABLE)
            .send();
        return success({ coaches: item?.coaches ?? request.coaches });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
