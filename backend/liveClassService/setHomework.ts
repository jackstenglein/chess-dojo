import {
    getLiveClassHomeworkId,
    LIVE_CLASS_HOMEWORK_TYPE,
    LiveClassHomework,
    setLiveClassHomeworkRequestSchema,
} from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseBody,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { getUser, LIVE_CLASSES_TABLE, UpdateItemBuilder } from '../directoryService/database';
import { isAdminOrClassCoach } from './coaches';

/**
 * Sets the homework for a live class recording, replacing any existing homework.
 * The caller must be an admin or a coach of the class.
 * @param event The event that triggered the request.
 * @returns The saved homework.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: ', event);
        const userInfo = requireUserInfo(event);
        const user = await getUser(userInfo.username);
        const request = parseBody(event, setLiveClassHomeworkRequestSchema);
        if (!(await isAdminOrClassCoach(user, request.classId))) {
            throw new ApiError({
                statusCode: 403,
                publicMessage: `You must be a coach of this class to perform this action`,
            });
        }

        const homework = await new UpdateItemBuilder<LiveClassHomework>()
            .key('type', LIVE_CLASS_HOMEWORK_TYPE)
            .key('id', getLiveClassHomeworkId(request.classId, request.date))
            .set('name', request.name)
            .set('pgn', request.pgn)
            .set('updatedAt', new Date().toISOString())
            .return('ALL_NEW')
            .table(LIVE_CLASSES_TABLE)
            .send();
        return success({ homework });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
