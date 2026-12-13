import {
    CompleteOpeningSessionRequest,
    CreateOpeningRepertoireRequest,
    FromCourseRequest,
    FromGameRequest,
    OpeningBudgetResponse,
    OpeningColor,
    OpeningRepertoireListResponse,
    OpeningRepertoireResponse,
    OpeningSrsReviewRequest,
    ShareOpeningRepertoireRequest,
    UpdateIgnoredGapsRequest,
    UpdateOpeningRepertoireRequest,
} from '@/database/openings';
import { User } from '@/database/user';
import { OpeningSrsCard } from '@jackstenglein/chess-dojo-common/src/openings/database';
import { AxiosResponse } from 'axios';
import { axiosService } from './axiosService';

/** Due SRS cards returned by `/openings/srs/due`. */
export interface OpeningSrsDueResponse {
    cards: Array<
        OpeningSrsCard & {
            repertoireOwner: string;
            repertoireId: string;
            repertoireName?: string;
            color?: OpeningColor;
        }
    >;
}

/** Response from session complete. */
export interface CompleteOpeningSessionResponse {
    user: User;
    repertoireSummaries?: OpeningRepertoireListResponse['repertoires'];
}

/**
 * OpeningsApiContextType provides an API for Openings repertoires, coverage, SRS, and sessions.
 */
export interface OpeningsApiContextType {
    listOpenings: (color?: OpeningColor) => Promise<AxiosResponse<OpeningRepertoireListResponse>>;
    listSharedOpenings: () => Promise<AxiosResponse<OpeningRepertoireListResponse>>;
    createOpening: (
        request: CreateOpeningRepertoireRequest,
    ) => Promise<AxiosResponse<OpeningRepertoireResponse>>;
    getOpening: (owner: string, id: string) => Promise<AxiosResponse<OpeningRepertoireResponse>>;
    getPublicOpening: (
        owner: string,
        id: string,
    ) => Promise<AxiosResponse<OpeningRepertoireResponse>>;
    listPublicOpenings: (
        owner: string,
    ) => Promise<AxiosResponse<OpeningRepertoireListResponse>>;
    updateOpening: (
        owner: string,
        id: string,
        request: UpdateOpeningRepertoireRequest,
    ) => Promise<AxiosResponse<OpeningRepertoireResponse>>;
    deleteOpening: (owner: string, id: string) => Promise<AxiosResponse<{ success: boolean }>>;
    shareOpening: (
        request: ShareOpeningRepertoireRequest,
    ) => Promise<AxiosResponse<OpeningRepertoireResponse>>;
    getOpeningBudget: (
        owner: string,
        id: string,
    ) => Promise<AxiosResponse<OpeningBudgetResponse>>;
    updateIgnoredGaps: (
        owner: string,
        id: string,
        request: UpdateIgnoredGapsRequest,
    ) => Promise<AxiosResponse<OpeningRepertoireResponse>>;
    fromCourse: (
        owner: string,
        id: string,
        request: FromCourseRequest,
    ) => Promise<AxiosResponse<OpeningRepertoireResponse>>;
    fromGame: (request: FromGameRequest) => Promise<AxiosResponse<OpeningRepertoireResponse>>;
    listSrsDue: () => Promise<AxiosResponse<OpeningSrsDueResponse>>;
    reviewSrs: (request: OpeningSrsReviewRequest) => Promise<AxiosResponse<OpeningSrsDueResponse>>;
    completeOpeningSession: (
        request: CompleteOpeningSessionRequest,
    ) => Promise<AxiosResponse<CompleteOpeningSessionResponse>>;
}

function authHeaders(idToken: string) {
    return { Authorization: `Bearer ${idToken}` };
}

export function listOpenings(idToken: string, color?: OpeningColor) {
    return axiosService.get<OpeningRepertoireListResponse>('/openings', {
        params: color ? { color } : undefined,
        headers: authHeaders(idToken),
        functionName: 'listOpenings',
    });
}

export function listSharedOpenings(idToken: string) {
    return axiosService.get<OpeningRepertoireListResponse>('/openings/shared', {
        headers: authHeaders(idToken),
        functionName: 'listSharedOpenings',
    });
}

export function createOpening(idToken: string, request: CreateOpeningRepertoireRequest) {
    return axiosService.post<OpeningRepertoireResponse>('/openings', request, {
        headers: authHeaders(idToken),
        functionName: 'createOpening',
    });
}

export function getOpening(idToken: string, owner: string, id: string) {
    return axiosService.get<OpeningRepertoireResponse>(`/openings/${owner}/${id}`, {
        headers: authHeaders(idToken),
        functionName: 'getOpening',
    });
}

export function getPublicOpening(owner: string, id: string) {
    return axiosService.get<OpeningRepertoireResponse>(`/public/openings/${owner}/${id}`, {
        functionName: 'getPublicOpening',
    });
}

export function listPublicOpenings(owner: string) {
    return axiosService.get<OpeningRepertoireListResponse>(`/public/openings/${owner}`, {
        functionName: 'listPublicOpenings',
    });
}

export function updateOpening(
    idToken: string,
    owner: string,
    id: string,
    request: UpdateOpeningRepertoireRequest,
) {
    return axiosService.put<OpeningRepertoireResponse>(`/openings/${owner}/${id}`, request, {
        headers: authHeaders(idToken),
        functionName: 'updateOpening',
    });
}

export function deleteOpening(idToken: string, owner: string, id: string) {
    return axiosService.delete<{ success: boolean }>(`/openings/${owner}/${id}`, {
        headers: authHeaders(idToken),
        functionName: 'deleteOpening',
    });
}

export function shareOpening(idToken: string, request: ShareOpeningRepertoireRequest) {
    const { owner, id, ...body } = request;
    return axiosService.put<OpeningRepertoireResponse>(
        `/openings/${owner}/${id}/share`,
        body,
        {
            headers: authHeaders(idToken),
            functionName: 'shareOpening',
        },
    );
}

export function getOpeningBudget(idToken: string, owner: string, id: string) {
    return axiosService.get<OpeningBudgetResponse>(`/openings/${owner}/${id}/budget`, {
        headers: authHeaders(idToken),
        functionName: 'getOpeningBudget',
    });
}

export function updateIgnoredGaps(
    idToken: string,
    owner: string,
    id: string,
    request: UpdateIgnoredGapsRequest,
) {
    return axiosService.put<OpeningRepertoireResponse>(
        `/openings/${owner}/${id}/ignored-gaps`,
        request,
        {
            headers: authHeaders(idToken),
            functionName: 'updateIgnoredGaps',
        },
    );
}

export function fromCourse(
    idToken: string,
    owner: string,
    id: string,
    request: FromCourseRequest,
) {
    return axiosService.post<OpeningRepertoireResponse>(
        `/openings/${owner}/${id}/from-course`,
        request,
        {
            headers: authHeaders(idToken),
            functionName: 'fromCourse',
        },
    );
}

export function fromGame(idToken: string, request: FromGameRequest) {
    const { targetOwner, targetId, ...body } = request;
    return axiosService.post<OpeningRepertoireResponse>(
        `/openings/${targetOwner}/${targetId}/from-game`,
        { targetOwner, targetId, ...body },
        {
            headers: authHeaders(idToken),
            functionName: 'fromGame',
        },
    );
}

export function listSrsDue(idToken: string) {
    return axiosService.get<OpeningSrsDueResponse>('/openings/srs/due', {
        headers: authHeaders(idToken),
        functionName: 'listSrsDue',
    });
}

export function reviewSrs(idToken: string, request: OpeningSrsReviewRequest) {
    return axiosService.post<OpeningSrsDueResponse>('/openings/srs/review', request, {
        headers: authHeaders(idToken),
        functionName: 'reviewSrs',
    });
}

export function completeOpeningSession(idToken: string, request: CompleteOpeningSessionRequest) {
    return axiosService.post<CompleteOpeningSessionResponse>(
        '/openings/sessions/complete',
        request,
        {
            headers: authHeaders(idToken),
            functionName: 'completeOpeningSession',
        },
    );
}
