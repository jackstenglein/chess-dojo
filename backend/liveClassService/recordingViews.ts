import {
    getSubscriptionTier,
    SubscriptionTier,
    User,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    getRecordingMonthViewsId,
    RECORDING_MONTH_VIEWS_TYPE,
    RECORDING_VIEWS_TYPE,
} from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { ApiError } from '../directoryService/api';
import { LIVE_CLASSES_TABLE, UpdateItemBuilder } from '../directoryService/database';

/**
 * Throws a 403 error if the user cannot access the recording.
 * @param user The user to check.
 * @param s3Key The S3 key of the recording.
 */
export async function requireRecordingAccess(user: User, s3Key: string) {
    if (user.isAdmin) {
        return;
    }
    if (s3Key.startsWith(SubscriptionTier.GameReview)) {
        if (getSubscriptionTier(user) !== SubscriptionTier.GameReview) {
            throw new ApiError({
                statusCode: 403,
                publicMessage: `You must be a subscriber on the Sensei Review tier to download this recording`,
            });
        }
        return;
    }

    const { courseForRecording, loadWorkshopCourses, requireLiveClassContentAccess } =
        await import('./courseAccess');
    const courses = await loadWorkshopCourses();
    const liveClasses = await loadLectureClassesForAccess();
    requireLiveClassContentAccess(user, s3Key, courseForRecording(courses, liveClasses, s3Key));
}

async function loadLectureClassesForAccess() {
    const { QueryCommand } = await import('@aws-sdk/client-dynamodb');
    const { unmarshall } = await import('@aws-sdk/util-dynamodb');
    const { dynamo, LIVE_CLASSES_TABLE } = await import('../directoryService/database');
    const classes: { id: string; awsS3Folder?: string; recordings?: { s3Key: string }[] }[] = [];
    let lastEvaluatedKey:
        Record<string, import('@aws-sdk/client-dynamodb').AttributeValue> | undefined;
    do {
        const response = await dynamo.send(
            new QueryCommand({
                TableName: LIVE_CLASSES_TABLE,
                KeyConditionExpression: '#type = :type',
                ExpressionAttributeNames: { '#type': 'type' },
                ExpressionAttributeValues: { ':type': { S: SubscriptionTier.Lecture } },
                ExclusiveStartKey: lastEvaluatedKey,
            }),
        );
        classes.push(
            ...(response.Items ?? []).map(
                (item) =>
                    unmarshall(item) as {
                        id: string;
                        awsS3Folder?: string;
                        recordings?: { s3Key: string }[];
                    },
            ),
        );
        lastEvaluatedKey = response.LastEvaluatedKey;
    } while (lastEvaluatedKey);
    return classes;
}

/**
 * Adds one to the all-time view count of a recording played from S3. Recordings on YouTube
 * are left out, because YouTube counts those.
 * @param s3Key The S3 key of the recording.
 */
export async function countSiteView(s3Key: string) {
    await logFailure(
        s3Key,
        new UpdateItemBuilder()
            .key('type', RECORDING_VIEWS_TYPE)
            .key('id', s3Key)
            .add('views', 1)
            .setIfNotExists('firstViewedAt', new Date().toISOString())
            .table(LIVE_CLASSES_TABLE)
            .send(),
    );
}

/**
 * Counts that a recording was opened this month, wherever it plays from.
 * @param s3Key The S3 key of the recording.
 * @param username The member who opened it, if they are signed in.
 */
export async function countOpen(s3Key: string, username?: string) {
    const now = new Date().toISOString();
    await logFailure(
        s3Key,
        new UpdateItemBuilder()
            .key('type', RECORDING_MONTH_VIEWS_TYPE)
            .key('id', getRecordingMonthViewsId(now.slice(0, 7), s3Key))
            .add('views', 1)
            .add('viewers', username ? new Set([username]) : undefined)
            .setIfNotExists('firstViewedAt', now)
            .table(LIVE_CLASSES_TABLE)
            .send(),
    );
}

/** Waits for the update. A failure is only logged, so that it never stops the recording. */
async function logFailure(s3Key: string, update: Promise<unknown>) {
    try {
        await update;
    } catch (err) {
        console.error(`Failed to count view of ${s3Key}:`, err);
    }
}
