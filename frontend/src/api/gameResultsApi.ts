import { GetGameResultsResponse } from '@jackstenglein/chess-dojo-common/src/gameResults/api';
import { AxiosResponse } from 'axios';
import { axiosService } from './axiosService';

/**
 * Gets a member's stored rapid and classical results from their linked Lichess and Chess.com
 * accounts. The first request for an account starts importing its games in the background;
 * request again while any account's status is `importing` to see more of them.
 * @param username The member's Dojo username.
 */
export function getGameResults(username: string): Promise<AxiosResponse<GetGameResultsResponse>> {
    return axiosService.get<GetGameResultsResponse>(
        `/game-results/${encodeURIComponent(username)}`,
        { functionName: 'getGameResults' },
    );
}
