import {
    DojoDrillsStats,
    RecordDojoDrillsEventsRequest,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/api';
import {
    AnswerDailyMixRequest,
    CheckDailyMixRequest,
    DailyMixHistory,
    DailyMixLeaderboard,
    DailyMixLifetimeLeaderboard,
    DailyMixSet,
    GetDailyMixLeaderboardRequest,
    GetDailyMixSetRequest,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import {
    CreateDailyMixCommentRequest,
    DailyMixComment,
    DeleteDailyMixCommentRequest,
    ReactToDailyMixCommentRequest,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMixComments';
import {
    GetDojoDrillsProgressResponse,
    SaveDojoDrillsProgressRequest,
    SaveDojoDrillsProgressResponse,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/progress';
import { AxiosResponse } from 'axios';
import { axiosService } from './axiosService';

/** Saves what the signed-in member did in Dojo Drills. */
export function recordDojoDrillsEvents(
    request: RecordDojoDrillsEventsRequest,
): Promise<AxiosResponse<{ saved: number }>> {
    return axiosService.post<{ saved: number }>('/dojo-drills/events', request, {
        functionName: 'recordDojoDrillsEvents',
    });
}

/** Loads the signed-in member's levels, sets and stats in the drills. */
export function getDojoDrillsProgress(): Promise<AxiosResponse<GetDojoDrillsProgressResponse>> {
    return axiosService.get<GetDojoDrillsProgressResponse>('/dojo-drills/progress', {
        functionName: 'getDojoDrillsProgress',
    });
}

/** Saves one part of the member's progress. Fails with 409 if another device saved since. */
export function saveDojoDrillsProgress(
    request: SaveDojoDrillsProgressRequest,
): Promise<AxiosResponse<SaveDojoDrillsProgressResponse>> {
    return axiosService.put<SaveDojoDrillsProgressResponse>('/dojo-drills/progress', request, {
        functionName: 'saveDojoDrillsProgress',
    });
}

/** Returns the usage of Dojo Drills over the last days, today included. Admins only. */
export function getDojoDrillsStats(days: number): Promise<AxiosResponse<DojoDrillsStats>> {
    return axiosService.get<DojoDrillsStats>('/admin/dojo-drills/stats', {
        params: { days },
        functionName: 'getDojoDrillsStats',
    });
}

/** Returns everything the signed-in member has done in Daily Mix. */
export function getDailyMixHistory(): Promise<AxiosResponse<DailyMixHistory>> {
    return axiosService.get<DailyMixHistory>('/dojo-drills/daily-mix', {
        functionName: 'getDailyMixHistory',
    });
}

/** Returns a set of Daily Mix. It has the solutions and results once the member has finished it. */
export function getDailyMixSet({
    date,
    level,
}: GetDailyMixSetRequest): Promise<AxiosResponse<DailyMixSet>> {
    return axiosService.get<DailyMixSet>(`/dojo-drills/daily-mix/${date}/${level}`, {
        functionName: 'getDailyMixSet',
    });
}

/** Saves the member's move for the next puzzle of a set, and returns the set. */
export function answerDailyMix(
    request: AnswerDailyMixRequest,
): Promise<AxiosResponse<DailyMixSet>> {
    return axiosService.post<DailyMixSet>('/dojo-drills/daily-mix/answers', request, {
        functionName: 'answerDailyMix',
    });
}

/** Judges the moves so far of someone who is not signed in, and returns the set. Saves nothing. */
export function checkDailyMix(request: CheckDailyMixRequest): Promise<AxiosResponse<DailyMixSet>> {
    return axiosService.post<DailyMixSet>('/public/dojo-drills/daily-mix/check', request, {
        functionName: 'checkDailyMix',
    });
}

/** Returns the best scores of a day in Daily Mix. */
export function getDailyMixLeaderboard({
    date,
}: GetDailyMixLeaderboardRequest): Promise<AxiosResponse<DailyMixLeaderboard>> {
    return axiosService.get<DailyMixLeaderboard>(
        `/public/dojo-drills/daily-mix/leaderboard/${date}`,
        { functionName: 'getDailyMixLeaderboard' },
    );
}

/** Returns the best over all days of Daily Mix. */
export function getDailyMixLifetimeLeaderboard(): Promise<
    AxiosResponse<DailyMixLifetimeLeaderboard>
> {
    return axiosService.get<DailyMixLifetimeLeaderboard>(
        '/public/dojo-drills/daily-mix/leaderboard/lifetime',
        { functionName: 'getDailyMixLifetimeLeaderboard' },
    );
}

/** Returns the comments on a set of Daily Mix, best first. */
export function listDailyMixComments({
    date,
    level,
}: GetDailyMixSetRequest): Promise<AxiosResponse<{ comments: DailyMixComment[] }>> {
    return axiosService.get<{ comments: DailyMixComment[] }>(
        `/public/dojo-drills/daily-mix/comments/${date}/${level}`,
        { functionName: 'listDailyMixComments' },
    );
}

/** Adds a comment to a set the member has finished, and returns it. */
export function createDailyMixComment(
    request: CreateDailyMixCommentRequest,
): Promise<AxiosResponse<DailyMixComment>> {
    return axiosService.post<DailyMixComment>('/dojo-drills/daily-mix/comments', request, {
        functionName: 'createDailyMixComment',
    });
}

/** Saves the member's upvote and reactions to a comment, and returns the comment. */
export function reactToDailyMixComment(
    request: ReactToDailyMixCommentRequest,
): Promise<AxiosResponse<DailyMixComment>> {
    return axiosService.put<DailyMixComment>('/dojo-drills/daily-mix/comments/reactions', request, {
        functionName: 'reactToDailyMixComment',
    });
}

/** Deletes a comment. */
export function deleteDailyMixComment({
    date,
    level,
    id,
}: DeleteDailyMixCommentRequest): Promise<AxiosResponse<{ id: string }>> {
    return axiosService.delete<{ id: string }>(
        `/dojo-drills/daily-mix/comments/${date}/${level}/${id}`,
        { functionName: 'deleteDailyMixComment' },
    );
}
