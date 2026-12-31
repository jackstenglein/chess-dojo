import {
    getSubscriptionTier,
    SubscriptionTier,
    User,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    getLiveClassHomeworkId,
    getLiveClassHomeworkRequestSchema,
    LIVE_CLASS_HOMEWORK_TYPE,
    LiveClassHomework,
} from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseEvent,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { GetItemBuilder, getUser, LIVE_CLASSES_TABLE } from '../directoryService/database';
import { isAdminOrClassCoach } from './coaches';

/**
 * Returns the homework, including its PGN, for a live class recording. The caller must be
 * subscribed to the Workshops tier or higher, or be an admin or a coach of the class.
 * @param event The event that triggered the request.
 * @returns The homework for the recording.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: ', event);
        const request = parseEvent(event, getLiveClassHomeworkRequestSchema);
        const userInfo = requireUserInfo(event);
        const user = await getUser(userInfo.username);
        if (
            !(await canViewHomework(user, request.classId)) &&
            !(await isAdminOrClassCoach(user, request.classId))
        ) {
            throw new ApiError({
                statusCode: 403,
                publicMessage: `You do not have access to this homework`,
            });
        }

        const homework = await new GetItemBuilder<LiveClassHomework>()
            .key('type', LIVE_CLASS_HOMEWORK_TYPE)
            .key('id', getLiveClassHomeworkId(request.classId, request.date))
            .table(LIVE_CLASSES_TABLE)
            .send();
        if (!homework) {
            throw new ApiError({ statusCode: 404, publicMessage: 'Homework not found' });
        }
        return success({ homework });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * Returns true if the user can view the homework of every live class.
 * @param user The user to check.
 */
export async function canViewHomework(user: User, classId?: string): Promise<boolean> {
    if (user.isAdmin) {
        return true;
    }
    if (classId) {
        const { canAccessLiveClassContent, courseForLiveClass, loadWorkshopCourses } =
            await import('./courseAccess');
        const course = courseForLiveClass(await loadWorkshopCourses(), classId);
        if (course) {
            return canAccessLiveClassContent(user, SubscriptionTier.Lecture, course);
        }
    }
    const tier = getSubscriptionTier(user);
    return tier === SubscriptionTier.Lecture || tier === SubscriptionTier.GameReview;
}
