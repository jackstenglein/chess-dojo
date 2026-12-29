import { User } from '@/database/user';
import {
    GameReviewCohort,
    GameReviewCohortMember,
    GetGameReviewCohortRequest,
    GetLiveClassHomeworkRequest,
    GetLiveClassViewsResponse,
    GetRecordingRequest,
    LiveClass,
    LiveClassCoach,
    LiveClassHomework,
    PauseQueueDateRequest,
    ResetQueueDateRequest,
    SAMPLE_LIVE_CLASS_S3_KEY,
    SetGameReviewCohortsRequest,
    SetLiveClassCoachesRequest,
    SetLiveClassHomeworkRequest,
} from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { fetchAuthSession } from 'aws-amplify/auth';
import { AxiosResponse } from 'axios';
import { axiosService } from './axiosService';

interface GameReviewCohortResponse {
    gameReviewCohort: GameReviewCohort;
}

export interface LiveClassesApiContextType {
    /** Returns a list of live class recordings. */
    listRecordings: () => Promise<AxiosResponse<{ classes: LiveClass[] }>>;

    /** Returns a presigned URL for the recording. */
    getRecording: (request: GetRecordingRequest) => Promise<AxiosResponse<{ url: string }>>;

    /** Returns a specific game review cohort. */
    getGameReviewCohort: (
        request: GetGameReviewCohortRequest,
    ) => Promise<AxiosResponse<GameReviewCohortResponse>>;
}

export async function listRecordings() {
    const authTokens = await fetchAuthSession();
    const idToken = authTokens.tokens?.idToken?.toString();
    const url = idToken ? `/live-classes/recordings` : `/public/live-classes/recordings`;
    return axiosService.get<{ classes: LiveClass[] }>(url, {
        functionName: 'listRecordings',
    });
}

export function getRecording(request: GetRecordingRequest) {
    return axiosService.get<{ url: string }>(
        request.s3Key === SAMPLE_LIVE_CLASS_S3_KEY
            ? `/public/live-classes/recording`
            : `/live-classes/recording`,
        {
            params: request,
            functionName: 'getRecording',
        },
    );
}

/**
 * Counts that the caller opened a recording on YouTube. Recordings played from S3 are counted
 * by getRecording.
 * @param request The recording that was opened.
 */
export function viewRecording(request: GetRecordingRequest) {
    return axiosService.put(`/live-classes/recording/view`, request, {
        functionName: 'viewRecording',
    });
}

/**
 * Fetches the homework, including its PGN, for a live class recording. The caller must be
 * subscribed to the Workshops tier or higher, or be an admin or a coach of the class.
 * @param request The class and date of the recording.
 */
export function getLiveClassHomework(request: GetLiveClassHomeworkRequest) {
    return axiosService.get<{ homework: LiveClassHomework }>(`/live-classes/homework`, {
        params: request,
        functionName: 'getLiveClassHomework',
    });
}

/**
 * Sets the homework for a live class recording. The caller must be an admin or a coach of the
 * class.
 * @param request The class and date of the recording, and the homework to save.
 */
export function setLiveClassHomework(request: SetLiveClassHomeworkRequest) {
    return axiosService.put<{ homework: LiveClassHomework }>(`/live-classes/homework`, request, {
        functionName: 'setLiveClassHomework',
    });
}

/**
 * Admin-only: sets the coaches of a live class.
 * @param request The class and its coaches.
 */
export function setLiveClassCoaches(request: SetLiveClassCoachesRequest) {
    return axiosService.put<{ coaches: LiveClassCoach[] }>(`/admin/live-classes/coaches`, request, {
        functionName: 'setLiveClassCoaches',
    });
}

/**
 * Fetches a specific game review cohort.
 * @param request The get game review cohort request.
 * @returns The game review cohort specified in the request.
 */
export function getGameReviewCohort(request: GetGameReviewCohortRequest) {
    return axiosService.get<GameReviewCohortResponse>(`/public/game-review-cohort/${request.id}`, {
        functionName: 'getGameReviewCohort',
    });
}

/**
 * Resets the queue date for a specific game review cohort member to the current time.
 * The caller must be an admin.
 * @param request The reset queue date request.
 * @returns The updated game review cohort.
 */
export function resetQueueDate(request: ResetQueueDateRequest) {
    return axiosService.put<GameReviewCohortResponse>(
        `/admin/game-review-cohort/${request.id}/${request.username}/reset`,
        { functionName: 'resetQueueDate' },
    );
}

/**
 * Pauses the queue date for a specific game review cohort member. The caller must be an
 * admin or the member themeselves.
 * @param request The pause queue date request.
 * @returns The updated game review cohort.
 */
export function pauseQueueDate(request: PauseQueueDateRequest) {
    return axiosService.put<GameReviewCohortResponse>(
        `/game-review-cohort/${request.id}/${request.username}/pause`,
        { pause: request.pause },
        { functionName: 'pauseQueueDate' },
    );
}

export interface LectureTierUser {
    username: string;
    displayName: string;
    dojoCohort: string;
}

export interface ListGameReviewCohortsResponse {
    gameReviewCohorts: GameReviewCohort[];
    unassignedUsers: GameReviewCohortMember[];
    lectureUsers: LectureTierUser[];
}

/**
 * Admin-only: returns the views of every live class recording.
 */
export function getLiveClassViews() {
    return axiosService.get<GetLiveClassViewsResponse>(`/admin/live-classes/views`, {
        functionName: 'getLiveClassViews',
    });
}

/**
 * Fetches a list of all game review cohorts.
 */
export async function listGameReviewCohorts(): Promise<
    AxiosResponse<ListGameReviewCohortsResponse>
> {
    const response = await axiosService.get<{
        gameReviewCohorts: GameReviewCohort[];
        unassignedUsers: User[];
        lectureUsers: LectureTierUser[];
    }>(`/admin/game-review-cohorts`, {
        functionName: 'listGameReviewCohorts',
    });
    return {
        ...response,
        data: {
            ...response.data,
            unassignedUsers: response.data.unassignedUsers.map((u) => ({
                username: u.username,
                displayName: u.displayName,
                queueDate: u.createdAt,
                dojoCohort: u.dojoCohort,
            })),
        },
    };
}

export function setGameReviewCohorts(request: SetGameReviewCohortsRequest) {
    return axiosService.put<{ gameReviewCohorts: GameReviewCohort[] }>(
        `/admin/game-review-cohorts`,
        request,
        { functionName: 'setGameReviewCohorts' },
    );
}
