import { getRecordingRequestSchema } from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    errToApiGatewayProxyResultV2,
    parseBody,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { getUser } from '../directoryService/database';
import { countOpen, requireRecordingAccess } from './recordingViews';

/**
 * Counts that the caller opened a recording on YouTube. Recordings played from S3 are
 * counted by getRecording instead.
 * @param event The event that triggered the request.
 * @returns An empty object.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: ', event);
        const request = parseBody(event, getRecordingRequestSchema);
        const userInfo = requireUserInfo(event);
        await requireRecordingAccess(await getUser(userInfo.username), request.s3Key);
        await countOpen(request.s3Key, userInfo.username);
        return success({});
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
