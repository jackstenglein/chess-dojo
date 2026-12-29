import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
    getSubscriptionTier,
    SubscriptionTier,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    getRecordingRequestSchema,
    RECORDING_VIEWS_TYPE,
    SAMPLE_LIVE_CLASS_S3_KEY,
} from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseEvent,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { getUser, LIVE_CLASSES_TABLE, UpdateItemBuilder } from '../directoryService/database';

const S3_CLIENT = new S3Client({ region: 'us-east-1' });
const S3_BUCKET = process.env.s3Bucket;

/**
 * Generates and returns an S3 presigned URL to download a live class
 * recording.
 * @param event The event that triggered the request.
 * @returns The presigned S3 URL for the recording.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: ', event);
        const request = parseEvent(event, getRecordingRequestSchema);
        if (request.s3Key === SAMPLE_LIVE_CLASS_S3_KEY) {
            const url = await getRecordingUrl(request.s3Key);
            await countView(request.s3Key);
            return success({ url });
        }

        const userInfo = requireUserInfo(event);
        const user = await getUser(userInfo.username);
        const subscriptionTier = getSubscriptionTier(user);

        if (
            request.s3Key.startsWith(SubscriptionTier.GameReview) &&
            subscriptionTier !== SubscriptionTier.GameReview
        ) {
            throw new ApiError({
                statusCode: 403,
                publicMessage: `You must be a subscriber on the Game & Profile Review tier to download this recording`,
            });
        }
        if (
            subscriptionTier !== SubscriptionTier.GameReview &&
            subscriptionTier !== SubscriptionTier.Lecture
        ) {
            throw new ApiError({
                statusCode: 403,
                publicMessage: `You must be a subscriber on the Group Classes tier or higher to download this recording`,
            });
        }

        const url = await getRecordingUrl(request.s3Key);
        await countView(request.s3Key);
        return success({ url });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * Adds one to the recording's view count. A failure is only logged, so that it never
 * stops the recording from playing.
 * @param s3Key The S3 key of the recording.
 */
async function countView(s3Key: string) {
    try {
        await new UpdateItemBuilder()
            .key('type', RECORDING_VIEWS_TYPE)
            .key('id', s3Key)
            .add('views', 1)
            .setIfNotExists('firstViewedAt', new Date().toISOString())
            .table(LIVE_CLASSES_TABLE)
            .send();
    } catch (err) {
        console.error(`Failed to count view of ${s3Key}:`, err);
    }
}

async function getRecordingUrl(s3Key: string): Promise<string> {
    const command = new GetObjectCommand({ Bucket: S3_BUCKET, Key: s3Key });
    return await getSignedUrl(S3_CLIENT, command, { expiresIn: 86400 });
}
