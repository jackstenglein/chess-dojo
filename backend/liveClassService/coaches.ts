import { User } from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    canManageLiveClass,
    LIVE_CLASS_COACHES_TYPE,
    LiveClassCoaches,
} from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { GetItemBuilder, LIVE_CLASSES_TABLE } from '../directoryService/database';

/**
 * Returns true if the user is an admin or a coach of the given class.
 * @param user The user to check.
 * @param classId The id of the live class.
 */
export async function isAdminOrClassCoach(user: User, classId: string): Promise<boolean> {
    if (user.isAdmin) {
        return true;
    }
    const item = await new GetItemBuilder<LiveClassCoaches>()
        .key('type', LIVE_CLASS_COACHES_TYPE)
        .key('id', classId)
        .table(LIVE_CLASSES_TABLE)
        .send();
    return canManageLiveClass(user, item?.coaches);
}
