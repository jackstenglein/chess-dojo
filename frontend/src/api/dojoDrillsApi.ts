import {
    DojoDrillsStats,
    RecordDojoDrillsEventsRequest,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/api';
import {
    AnswerDailyMixRequest,
    CheckDailyMixRequest,
    DailyMixHistory,
    DailyMixLeaderboard,
    DailyMixSet,
    GetDailyMixLeaderboardRequest,
    GetDailyMixSetRequest,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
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
