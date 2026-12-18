import { FollowPositionRequest } from '@jackstenglein/chess-dojo-common/src/explorer/follower';
import { LichessTablebasePosition } from '@jackstenglein/chess-dojo-common/src/explorer/types';
import { AxiosResponse } from 'axios';
import {
    ExplorerPosition,
    ExplorerPositionFollower,
    LichessExplorerPosition,
} from '../database/explorer';
import { axiosService } from './axiosService';

/**
 * Provides an API for interacting with the position explorer.
 */
/** Optional filters when fetching an explorer position. */
export interface GetPositionOptions {
    /**
     * Lichess rating brackets (e.g. 1600, 1800). Passed through to the Lichess
     * opening explorer for coverage @ level. Omit for the unfiltered analysis tab.
     */
    ratings?: number[];
}

export interface ExplorerApiContextType {
    /**
     * Gets the ExplorerPosition with the provided FEN.
     * @param fen The FEN to fetch.
     * @param options Optional Lichess rating filters (coverage @ level).
     * @returns The ExplorerPosition, if it exists.
     */
    getPosition: (
        fen: string,
        options?: GetPositionOptions,
    ) => Promise<AxiosResponse<GetExplorerPositionResult>>;

    /**
     * Creates, updates or deletes an ExplorerPositionFollower with the provided parameters.
     * @param request The FollowPositionRequest to send.
     * @returns The new ExplorerPositionFollower or null if request.unfollow is true.
     */
    followPosition: (
        request: FollowPositionRequest,
    ) => Promise<AxiosResponse<ExplorerPositionFollower | null>>;

    /**
     * Fetches a list of positions the caller has followed.
     */
    listFollowedPositions: () => Promise<AxiosResponse<ListFollowedPositionsResponse>>;
}

/** The result from a GetExplorerPosition request. */
export interface GetExplorerPositionResult {
    /** The normalized FEN of the requested position. */
    normalizedFen: string;

    /** The data from the Dojo database. */
    dojo: ExplorerPosition | null;

    /** The data from the Dojo masters database. */
    masters: ExplorerPosition | null;

    /** The data from the Lichess database. */
    lichess: LichessExplorerPosition | null;

    /** The data from the Lichess tablebase API. */
    tablebase: LichessTablebasePosition | null;

    /** The follower config, if the caller is following the position. */
    follower: ExplorerPositionFollower | null;
}

/**
 * Gets the ExplorerPosition with the provided FEN.
 * @param idToken The id token of the current signed-in user.
 * @param fen The FEN to fetch.
 * @param options Optional Lichess rating filters (coverage @ level).
 * @returns An AxiosResponse containing the requested ExplorerPosition.
 */
export function getPosition(idToken: string, fen: string, options?: GetPositionOptions) {
    return axiosService.get<GetExplorerPositionResult>(`/explorer/position`, {
        params: {
            fen,
            ...(options?.ratings && options.ratings.length > 0
                ? { ratings: options.ratings.join(',') }
                : {}),
        },
        headers: { Authorization: 'Bearer ' + idToken },
        functionName: 'getPosition',
    });
}

/**
 * Creates, updates or deletes an ExplorerPositionFollower with the provided parameters.
 * @param idToken The id token of the current signed-in user.
 * @param request The FollowPositionRequest to send.
 * @returns The new ExplorerPositionFollower or null if request.unfollow is true.
 */
export function followPosition(idToken: string, request: FollowPositionRequest) {
    return axiosService.put<ExplorerPositionFollower | null>(
        `/explorer/position/follower`,
        request,
        {
            headers: { Authorization: 'Bearer ' + idToken },
            functionName: 'followPosition',
        },
    );
}

export interface ListFollowedPositionsResponse {
    /** The followed positions */
    positions: ExplorerPositionFollower[];
    /** The last evaluated key for pagination. */
    lastEvaluatedKey?: string;
}

/**
 * Fetches a list of positions the caller has followed.
 * @param idToken The id token of the current signed-in user.
 * @returns The list of followed positions.
 */
export function listFollowedPositions(idToken: string) {
    return axiosService.get<ListFollowedPositionsResponse>(`/explorer/position/follower`, {
        headers: { Authorization: `Bearer ${idToken}` },
        functionName: 'listFollowedPositions',
    });
}
