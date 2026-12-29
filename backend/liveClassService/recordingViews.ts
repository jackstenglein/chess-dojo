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
 * Throws a 403 error if the user's subscription does not include the recording.
 * @param user The user to check.
 * @param s3Key The S3 key of the recording.
 */
export function requireRecordingAccess(user: User, s3Key: string) {
    const subscriptionTier = getSubscriptionTier(user);
    if (
        s3Key.startsWith(SubscriptionTier.GameReview) &&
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
