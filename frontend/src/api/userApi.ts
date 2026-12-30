import { CreatePatRequest, CreatePatResponse, ListPatsResponse } from '@/database/pat';
import { RequirementProgress } from '@/database/requirement';
import {
    AdminUsagePeriod,
    AdminUsageTier,
    GetAdminStatsResponse,
    GetAdminUsageResponse,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { DiscordAuthRequest } from '@jackstenglein/chess-dojo-common/src/auth/discord';
import { LandingPageResultsResponse } from '@jackstenglein/chess-dojo-common/src/lead/admin';
import { AxiosResponse } from 'axios';
import { DateTime } from 'luxon';
import { FollowerEntry } from '../database/follower';
import { Graduation } from '../database/graduation';
import { UserStatistics } from '../database/statistics';
import { TimelineEntry, TimelineStudyInfo } from '../database/timeline';
import { User, UserSummary } from '../database/user';
import { axiosService } from './axiosService';

export interface UpdateUserOptions {
    /** Lets the request continue after the page unloads. */
    keepalive?: boolean;
}

/**
 * UserApiContextType provides an API for interacting with the current signed-in user.
 */
export interface UserApiContextType {
    /**
     * checkUserAccess returns a 200 OK if the current signed-in user has an active subscription
     * on chessdojo.shop and an error otherwise.
     * @returns An empty AxiosResponse if the current user has an active subscription.
     */
    checkUserAccess: () => Promise<AxiosResponse<User>>;

    /**
     * getUser returns the current signed-in user.
     * @returns An AxiosResponse containing the current user in the data field.
     */
    getUser: () => Promise<AxiosResponse<User>>;

    /**
     * getUserPublic returns the user with the provided username.
     * @returns An AxiosResponse containing the provided user in the data field.
     */
    getUserPublic: (username: string) => Promise<AxiosResponse<User>>;

    /**
     * Gets a list of user summaries for the given usernames. Max of 100 usernames at a time.
     * @param usernames The usernames to get.
     * @returns An AxiosResponse containing the list of user summaries.
     */
    getUserSummaries: (usernames: string[]) => Promise<AxiosResponse<UserSummary[]>>;

    /**
     * listUserTimeline returns a list of the provided user's timeline entries.
     * @param owner The username to fetch timeline entries for.
     * @param startKey The optional start key to use when searching.
     * @returns A ListUserTimelineResponse
     */
    listUserTimeline: (owner: string, startKey?: string) => Promise<ListUserTimelineResponse>;

    /**
     * listUsersByCohort returns a list of users in the provided cohort.
     * @param cohort The cohort to get users in.
     * @param startKey The optional start key to use when searching.
     * @returns A list of users in the provided cohort.
     */
    listUsersByCohort: (cohort: string, startKey?: string) => Promise<User[]>;

    /**
     * searchUsers returns a list of users matching the provided search query.
     * @param query The query to match users against.
     * @param fields The fields to check the query against.
     * @param startKey The optional startKey to use for pagination.
     * @returns A list of users matching the provided query and fields.
     */
    searchUsers: (query: string, fields: string[], startKey?: string) => Promise<User[]>;

    /**
     * updateUser applies the given updates to the current signed-in user.
     * @param update The updates to apply.
     * @param autopickCohort Whether to automatically pick a cohort for the user based on the rating system and username.
     * @param options Set `keepalive` to let the request continue after the page unloads.
     * @returns An AxiosResponse containing the updated user in the data field.
     */
    updateUser: (
        update: Partial<User>,
        autopickCohort?: boolean,
        options?: UpdateUserOptions,
    ) => Promise<AxiosResponse<User>>;

    /**
     * resetUserProgress clears the current user's training plan progress.
     * @param confirm The required confirmation text.
     * @returns An AxiosResponse containing the updated user in the data field.
     */
    resetUserProgress: (confirm: string) => Promise<AxiosResponse<User>>;

    /**
     * updateUserProgress updates the current user's progress on the provided requirement.
     * @param request The request to update the progress.
     * @returns An AxiosResponse containing the updated user and timeline entry in the data field.
     */
    updateUserProgress: (
        request: UpdateUserProgressRequest,
    ) => Promise<AxiosResponse<{ user: User; timelineEntry: TimelineEntry }>>;

    /**
     * updateUserTimeline sets the current user's timeline for the provided requirement.
     * @param request The request to update the user's timeline.
     * @returns An AxiosResponse containing the updated user in the data field.
     */
    updateUserTimeline: (request: UpdateUserTimelineRequest) => Promise<AxiosResponse<User>>;

    /**
     * graduate creates a new graduation object for the given user and updates them to the next cohort.
     * @param comments The comments the user wants to add to their graduation object.
     * @returns An AxiosResponse containing the new graduation object and the user update.
     */
    graduate: (comments: string) => Promise<AxiosResponse<GraduationResponse>>;

    /**
     * @returns An AxiosResponse containing the user statistics.
     */
    getUserStatistics: () => Promise<AxiosResponse<UserStatistics>>;

    /**
     * Fetches the FollowerEntry for the current signed-in user and the given poster, if it exists.
     * @param poster The person being followed.
     * @returns The FollowerEntry or null if it does not exist.
     */
    getFollower: (poster: string) => Promise<AxiosResponse<FollowerEntry | null>>;

    /**
     * Edits the follower state of the current signed-in user for the given poster.
     * @param poster The username of the person to follow or unfollow.
     * @param action Whether to follow or unfollow the user.
     * @returns An empty AxiosResponse if successful.
     */
    editFollower: (
        poster: string,
        action: 'follow' | 'unfollow',
    ) => Promise<AxiosResponse<FollowerEntry | null>>;

    /**
     * Fetches a list of followers for the given user.
     * @param username The username of the person to list followers for.
     * @param startKey An optional start key for pagination.
     * @returns The list of followers and the next start key.
     */
    listFollowers: (
        username: string,
        startKey?: string,
    ) => Promise<AxiosResponse<ListFollowersResponse>>;

    /**
     * Fetches the list of users the given user is following.
     * @param username The username of the person to list who they are following.
     * @param startKey An optional start key for pagination.
     * @returns The list of who they are following and the next start key.
     */
    listFollowing: (
        username: string,
        startKey?: string,
    ) => Promise<AxiosResponse<ListFollowersResponse>>;

    /**
     * Connects or disconnects a user's Discord account.
     * @param request The connection or disconnection request.
     * @returns An empty AxiosResponse.
     */
    discordAuth: (
        request: DiscordAuthRequest,
    ) => Promise<AxiosResponse<Partial<Pick<User, 'discordUsername' | 'discordId'>>>>;

    /**
     * Creates a new personal access token for the current signed-in user.
     * @param request The token creation request.
     * @returns An AxiosResponse containing the token metadata and the raw token value.
     */
    createPersonalAccessToken: (
        request: CreatePatRequest,
    ) => Promise<AxiosResponse<CreatePatResponse>>;

    /**
     * Lists the personal access tokens of the current signed-in user.
     * @returns An AxiosResponse containing the list of tokens (metadata only).
     */
    listPersonalAccessTokens: () => Promise<AxiosResponse<ListPatsResponse>>;

    /**
     * Deletes the personal access token with the given id.
     * @param id The id of the token to delete.
     * @returns An empty AxiosResponse.
     */
    deletePersonalAccessToken: (id: string) => Promise<AxiosResponse>;
}

/**
 * checkUserAccess returns a 200 OK if the current signed-in user has an active subscription
 * on chessdojo.shop and an error otherwise.
 * @param idToken The id token of the current signed-in user.
 * @returns An empty AxiosResponse if the current user has an active subscription.
 */
export function checkUserAccess(idToken: string) {
    return axiosService.get<User>('/user/access/v2', {
        headers: {
            Authorization: 'Bearer ' + idToken,
        },
        functionName: 'checkUserAccess',
    });
}

/**
 * getUser returns the current signed-in user.
 * @param idToken The id token of the current signed-in user.
 * @returns An AxiosResponse containing the current user in the data field.
 */
export function getUser(idToken: string) {
    return axiosService.get<User>('/user', {
        headers: {
            Authorization: 'Bearer ' + idToken,
        },
        functionName: 'getUser',
    });
}

/**
 * getUserPublic returns the public information for the provided username.
 * @param username The user to fetch public information for.
 * @returns An AxiosResponse containing the requested user.
 */
export function getUserPublic(username: string) {
    return axiosService.get<User>('/public/user/' + username, {
        functionName: 'getUserPublic',
    });
}

/** The billing path hint for an admin-only user. */
export type AdminBillingPathHint = 'override' | 'stripe' | 'wix' | 'none';

/** The user as viewed by an admin. */
export interface UserAdminView extends User {
    /** The email of the user. */
    email: string;
    /** The email of the user on wix. */
    wixEmail: string;
}

/** The response from an admin getting a user. */
export interface AdminUserResponse {
    /** The user. */
    user: UserAdminView;
    /** The admin hints. */
    adminHints: {
        /** The billing path hint. */
        billingPath: AdminBillingPathHint;
    };
}

/** The request to put a complimentary (OVERRIDE) subscription for an admin-only user. */
export interface PutAdminComplimentaryRequest {
    /** The subscription tier to set. */
    subscriptionTier: string;
    /** RFC3339 or empty for no expiry */
    expiresAt?: string;
}

/**
 * Admin-only: returns the target user (same shape as GET /user) plus billing hints.
 * @param username The username of the user to get.
 * @returns An AxiosResponse containing the admin user response.
 */
export function getAdminUser(username: string) {
    return axiosService.get<AdminUserResponse>(`/admin/user/${encodeURIComponent(username)}`, {
        functionName: 'getAdminUser',
    });
}

/**
 * Admin-only: returns account, activity and conversion stats for the admin stats page.
 * @returns An AxiosResponse containing the stats.
 */
export function getAdminStatistics() {
    return axiosService.get<GetAdminStatsResponse>(`/admin/site-stats`, {
        functionName: 'getAdminStatistics',
    });
}

/**
 * Admin-only: returns every landing page's sign-ups and every run of the /tactics test.
 * @returns An AxiosResponse containing the results.
 */
export function getAdminLandingPages() {
    return axiosService.get<LandingPageResultsResponse>(`/admin/landing-pages`, {
        functionName: 'getAdminLandingPages',
    });
}

/**
 * Admin-only: returns training plan usage (progress logged, tasks completed, time
 * and points) for the admin stats page.
 * @param params The period to group by, the kind of member, the cohort (empty for
 * all) and the period to break down ("all" for overall).
 * @returns An AxiosResponse containing the usage.
 */
export function getAdminUsage(params: {
    period: AdminUsagePeriod;
    tier: AdminUsageTier;
    cohort: string;
    window: string;
    /** Pass 'scorecard', 'engagement' or 'dashboard' to get only that part, which is much faster. */
    only?: 'scorecard' | 'engagement' | 'dashboard' | 'results';
}) {
    return axiosService.get<GetAdminUsageResponse>(`/admin/site-stats/usage`, {
        params,
        functionName: 'getAdminUsage',
    });
}

/**
 * Admin-only: grants or updates complimentary (OVERRIDE) subscription for the user.
 * @param username The username of the user to put the complimentary subscription for.
 * @param request The request to put the complimentary subscription.
 * @returns An AxiosResponse containing the updated user.
 */
export function putAdminComplimentary(username: string, request: PutAdminComplimentaryRequest) {
    return axiosService.put<User>(
        `/admin/user/${encodeURIComponent(username)}/complimentary`,
        request,
        {
            functionName: 'putAdminComplimentary',
        },
    );
}

/**
 * Admin-only: removes active complimentary (OVERRIDE) subscription for the user.
 * @param username The username of the user to delete the complimentary subscription for.
 * @returns An AxiosResponse containing the updated user.
 */
export function deleteAdminComplimentary(username: string) {
    return axiosService.delete<User>(`/admin/user/${encodeURIComponent(username)}/complimentary`, {
        functionName: 'deleteAdminComplimentary',
    });
}

/** The roles admins can grant. Full admins can only be made in the database. */
export type GrantableRole =
    'isJuniorAdmin' | 'isCalendarAdmin' | 'isTournamentAdmin' | 'isCoach' | 'isBetaTester';

/** A user with their roles. */
export type UserRoles = Pick<
    User,
    'username' | 'displayName' | 'dojoCohort' | 'isAdmin' | GrantableRole
>;

/**
 * Admin-only: returns every user who has a role.
 * @returns An AxiosResponse containing the users.
 */
export function listAdminRoles() {
    return axiosService.get<{ users: UserRoles[] }>(`/admin/roles`, {
        functionName: 'listAdminRoles',
    });
}

/**
 * Admin-only: grants or removes roles of the user.
 * @param username The username of the user to update.
 * @param roles The roles to grant (true) or remove (false). Others are not changed.
 * @returns An AxiosResponse containing the updated user.
 */
export function putAdminRoles(username: string, roles: Partial<Record<GrantableRole, boolean>>) {
    return axiosService.put<User>(`/admin/user/${encodeURIComponent(username)}/roles`, roles, {
        functionName: 'putAdminRoles',
    });
}

/**
 * Gets a list of user summaries for the given usernames. Max of 100 usernames at a time.
 * @param usernames The usernames to get.
 * @returns An AxiosResponse containing the list of user summaries.
 */
export function getUserSummaries(usernames: string[]) {
    return axiosService.post<UserSummary[]>(`/public/users`, usernames, {
        functionName: 'getUserSummaries',
    });
}

export interface ListUserTimelineResponse {
    entries: TimelineEntry[];
    lastEvaluatedKey: string;
}

/**
 * listUserTimeline returns a list of the provided user's timeline entries
 * @param owner The username to fetch timeline entries for.
 * @param startKey The optional start key to use when searching.
 * @returns A ListUserTimelineResponse
 */
export async function listUserTimeline(owner: string, startKey?: string) {
    const params = { startKey };
    const resp = await axiosService.get<ListUserTimelineResponse>(
        `/public/user/${owner}/timeline`,
        {
            params,
            functionName: 'listUserTimeline',
        },
    );
    return resp.data;
}

interface ListUsersResponse {
    users: User[];
    lastEvaluatedKey: string;
}

/**
 * listUsersByCohort returns a list of users in the provided cohort.
 * @param idToken The id token of the current signed-in user.
 * @param cohort The cohort to search for users.
 * @param startKey The optional startKey to use when searching.
 * @returns A list of users in the provided cohort.
 */
export async function listUsersByCohort(idToken: string, cohort: string, startKey?: string) {
    const params = { startKey };
    const result: User[] = [];
    do {
        const resp = await axiosService.get<ListUsersResponse>(`/user/${cohort}`, {
            params,
            headers: {
                Authorization: 'Bearer ' + idToken,
            },
            functionName: 'listUsersByCohort',
        });
        result.push(...resp.data.users);
        params.startKey = resp.data.lastEvaluatedKey;
    } while (params.startKey);
    return result;
}

/**
 * searchUsers returns a list of users matching the provided search query.
 * @param query The query to match users against.
 * @param fields The fields to check the query against.
 * @param startKey The optional startKey to use for pagination.
 * @returns A list of users matching the provided query and fields.
 */
export async function searchUsers(query: string, fields: string[], startKey?: string) {
    const params = { query, fields: fields.join(','), startKey };
    const result: User[] = [];

    do {
        const resp = await axiosService.get<ListUsersResponse>('/public/user/search', {
            params,
            functionName: 'searchUsers',
        });
        result.push(...resp.data.users);
        params.startKey = resp.data.lastEvaluatedKey;
    } while (params.startKey);

    return result;
}

/**
 * updateUser applies the given updates to the current signed-in user.
 * @param idToken The id token of the current signed-in user.
 * @param update The updates to apply.
 * @param callback A callback function to invoke with the update after it has succeeded on the backend.
 * @param autopickCohort Whether to automatically pick a cohort for the user based on the rating system and username.
 * @param options Set `keepalive` to let the request continue after the page unloads.
 * @returns An AxiosResponse containing the updated user in the data field.
 */
export async function updateUser(
    idToken: string,
    update: Partial<User>,
    callback: (update: Partial<User>) => void,
    autopickCohort?: boolean,
    options?: UpdateUserOptions,
) {
    const result = await axiosService.put<User>(`/user`, update, {
        headers: {
            Authorization: 'Bearer ' + idToken,
        },
        params: {
            autopickCohort,
        },
        functionName: 'updateUser',
        // Only the fetch adapter supports keepalive.
        ...(options?.keepalive ? { adapter: 'fetch', fetchOptions: { keepalive: true } } : {}),
    });
    callback(result.data);
    return result;
}

/**
 * resetUserProgress clears the current user's training plan progress.
 * @param idToken The id token of the current signed-in user.
 * @param confirm The required confirmation text.
 * @param callback A callback function to invoke with the updated user after the reset succeeds.
 * @returns An AxiosResponse containing the updated user in the data field.
 */
export async function resetUserProgress(
    idToken: string,
    confirm: string,
    callback: (update: Partial<User>) => void,
) {
    const result = await axiosService.post<User>(
        '/user/progress/reset',
        { confirm },
        {
            headers: {
                Authorization: 'Bearer ' + idToken,
            },
            functionName: 'resetUserProgress',
        },
    );
    callback(result.data);
    return result;
}

export interface UpdateUserProgressRequest {
    /** The cohort the user is making progress in. */
    cohort: string;
    /** The id of the requirement to update. */
    requirementId: string;
    /** The count of the requirement before the update. */
    previousCount: number;
    /** The count of the requirement after the update. */
    newCount: number;
    /** The amount by which the user is increasing their time spent. */
    incrementalMinutesSpent: number;
    /** The optional date for which the update should apply. */
    date: DateTime | null;
    /** The user's optional comments for the progress update. */
    notes: string;
    /** Study items included in this progress update. */
    studyInfo?: TimelineStudyInfo;
}

/**
 * A progress response can predate a local pause. Only GET /user should sync the timer.
 */
function withoutClock(user: User): Partial<User> {
    const { timerSeconds, timerStartedAt, timerTaskId, ...rest } = user;
    return rest;
}

/**
 * updateUserProgress updates the current user's progress on the provided requirement.
 * @param idToken The id token of the current signed-in user.
 * @param request The request to update the progress.
 * @param callback A callback function to invoke with the update after it has succeeded on the backend.
 * @returns An AxiosResponse containing the updated user in the data field.
 */
export async function updateUserProgress(
    idToken: string,
    request: UpdateUserProgressRequest,
    callback: (update: Partial<User>) => void,
) {
    const result = await axiosService.post<{ user: User; timelineEntry: TimelineEntry }>(
        '/user/progress/v3',
        {
            ...request,
            date: request.date?.toUTC().toISO(),
        },
        {
            headers: {
                Authorization: 'Bearer ' + idToken,
            },
            functionName: 'updateUserProgress',
        },
    );
    callback(withoutClock(result.data.user));
    return result;
}

export interface UpdateUserTimelineRequest {
    /** The id of the requirement being updated. */
    requirementId: string;
    /** The user's new progress object for the requirement. */
    progress: RequirementProgress;
    /** The timeline entries to update. */
    updated: TimelineEntry[];
    /** The timeline entries to delete. */
    deleted: TimelineEntry[];
}

/**
 * updateUserTimeline sets the current user's timeline for the provided requirement.
 * @param idToken The id token of the current signed-in user.
 * @param request The request to update the user timeline.
 * @param callback A callback function to invoke with the update after it has succeeded on the backend.
 * @returns An AxiosResponse containing the updated user in the data field.
 */
export async function updateUserTimeline(
    idToken: string,
    request: UpdateUserTimelineRequest,
    callback: (update: Partial<User>) => void,
) {
    const result = await axiosService.post<User>(`/user/progress/timeline/v2`, request, {
        headers: {
            Authorization: `Bearer ${idToken}`,
        },
        functionName: 'updateUserTimeline',
    });
    callback(withoutClock(result.data));
    return result;
}

interface GraduationResponse {
    graduation: Graduation;
    userUpdate: Partial<User>;
}

/**
 * graduate creates a new graduation object for the current user. If successful,
 * the current user is updated to match the effects of the graduation.
 * @param idToken The id token of the current signed-in user.
 * @param comments The comments the user wants to add to their graduation.
 * @param callback A callback function to invoke with the user update upon success.
 * @returns An AxiosResponse containing the new graduation object and the user update.
 */
export async function graduate(
    idToken: string,
    comments: string,
    callback: (update: Partial<User>) => void,
) {
    const result = await axiosService.post<GraduationResponse>(
        '/user/graduate',
        { comments },
        {
            headers: {
                Authorization: 'Bearer ' + idToken,
            },
            functionName: 'graduate',
        },
    );
    callback(result.data.userUpdate);
    return result;
}

/**
 * @returns An AxiosResponse containing the user statistics.
 */
export function getUserStatistics() {
    return axiosService.get<UserStatistics>('/public/user/statistics', {
        functionName: 'getUserStatistics',
    });
}

/**
 * Fetches the FollowerEntry for the current signed-in user and the given poster, if it exists.
 * @param idToken The id token of the current signed-in user.
 * @param poster The person being followed.
 * @returns The FollowerEntry or null if it does not exist.
 */
export function getFollower(idToken: string, poster: string) {
    return axiosService.get<FollowerEntry | null>(`/user/followers/${poster}`, {
        headers: {
            Authorization: 'Bearer ' + idToken,
        },
        functionName: 'getFollower',
    });
}

/**
 * Edits the follower state of the current signed-in user for the given poster.
 * @param idToken The id token of the current signed-in user.
 * @param poster The username of the person to follow or unfollow.
 * @param action Whether to follow or unfollow the user.
 * @returns An empty AxiosResponse if successful.
 */
export function editFollower(idToken: string, poster: string, action: 'follow' | 'unfollow') {
    return axiosService.post<FollowerEntry | null>(
        `/user/followers`,
        { poster, action },
        {
            headers: {
                Authorization: 'Bearer ' + idToken,
            },
            functionName: 'editFollower',
        },
    );
}

export interface ListFollowersResponse {
    followers: FollowerEntry[];
    lastEvaluatedKey: string;
}

/**
 * Fetches the list of followers for the given user.
 * @param username The username of the person to list followers for.
 * @param startKey An optional start key for pagination.
 * @returns The list of followers and the next start key.
 */
export function listFollowers(username: string, startKey?: string) {
    return axiosService.get<ListFollowersResponse>(`/public/user/${username}/followers`, {
        params: { startKey },
        functionName: 'listFollowers',
    });
}

/**
 * Fetches the list of users the given user is following.
 * @param username The username of the person to list who they are following.
 * @param startKey An optional start key for pagination.
 * @returns The list of who they are following and the next start key.
 */
export function listFollowing(username: string, startKey?: string) {
    return axiosService.get<ListFollowersResponse>(`/public/user/${username}/following`, {
        params: { startKey },
        functionName: 'listFollowing',
    });
}

/**
 * Connects or disconnects a user's Discord account.
 * @param idToken The id token of the current signed-in user.
 * @param request The connection or disconnection request.
 * @returns An empty AxiosResponse.
 */
export function discordAuth(idToken: string, request: DiscordAuthRequest) {
    return axiosService.post<Partial<Pick<User, 'discordUsername' | 'discordId'>>>(
        `/discord-auth`,
        request,
        {
            headers: { Authorization: `Bearer ${idToken}` },
            functionName: 'discordAuth',
        },
    );
}

/**
 * Creates a new personal access token for the current signed-in user.
 * @param idToken The id token of the current signed-in user.
 * @param request The token creation request.
 * @returns An AxiosResponse containing the token metadata and the raw token value.
 */
export function createPersonalAccessToken(idToken: string, request: CreatePatRequest) {
    return axiosService.post<CreatePatResponse>(`/user/pat`, request, {
        headers: { Authorization: `Bearer ${idToken}` },
        functionName: 'createPersonalAccessToken',
    });
}

/**
 * Lists the personal access tokens of the current signed-in user.
 * @param idToken The id token of the current signed-in user.
 * @returns An AxiosResponse containing the list of tokens (metadata only).
 */
export function listPersonalAccessTokens(idToken: string) {
    return axiosService.get<ListPatsResponse>(`/user/pat`, {
        headers: { Authorization: `Bearer ${idToken}` },
        functionName: 'listPersonalAccessTokens',
    });
}

/**
 * Deletes the personal access token with the given id.
 * @param idToken The id token of the current signed-in user.
 * @param id The id of the token to delete.
 * @returns An empty AxiosResponse.
 */
export function deletePersonalAccessToken(idToken: string, id: string) {
    return axiosService.delete(`/user/pat/${encodeURIComponent(id)}`, {
        headers: { Authorization: `Bearer ${idToken}` },
        functionName: 'deletePersonalAccessToken',
    });
}
