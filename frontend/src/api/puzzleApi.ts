import {
    GetMateInOnePuzzleResponse,
    SubmitMateInOneSessionRequest,
    SubmitMateInOneSessionResponse,
} from '@jackstenglein/chess-dojo-common/src/mateInOne/api';
import {
    GetPuzzleHistoryRequest,
    GetPuzzleHistoryResponse,
    NextPuzzleRequest,
    NextPuzzleResponse,
} from '@jackstenglein/chess-dojo-common/src/puzzles/api';
import {
    GetPuzzleRushLeaderboardResponse,
    GetPuzzleRushPuzzleRequest,
    GetPuzzleRushPuzzleResponse,
    GetPuzzleRushSessionResponse,
    GetPuzzleRushSummaryResponse,
    ListPuzzleRushSessionsRequest,
    ListPuzzleRushSessionsResponse,
    SubmitPuzzleRushSessionRequest,
    SubmitPuzzleRushSessionResponse,
} from '@jackstenglein/chess-dojo-common/src/puzzles/rush/api';
import {
    SubmitSquareColorSessionRequest,
    SubmitSquareColorSessionResponse,
} from '@jackstenglein/chess-dojo-common/src/squareColors/api';
import {
    GetTacticsForgerFeedRequest,
    GetTacticsForgerFeedResponse,
    GetTacticsForgerLeaderboardResponse,
    GetTacticsForgerProgressResponse,
    GetTacticsForgerPuzzleVotesResponse,
    RemoveTacticsForgerPuzzleRequest,
    SaveTacticsForgerProgressRequest,
    SaveTacticsForgerProgressResponse,
    VoteTacticsForgerPuzzleRequest,
} from '@jackstenglein/chess-dojo-common/src/tacticsTrainer/api';
import { AxiosResponse } from 'axios';
import { axiosService } from './axiosService';

export interface PuzzleApiContextType {
    nextPuzzle: (request: NextPuzzleRequest) => Promise<AxiosResponse<NextPuzzleResponse>>;

    /** Returns the puzzle history for a given user. */
    getPuzzleHistory: (
        request: GetPuzzleHistoryRequest,
    ) => Promise<AxiosResponse<GetPuzzleHistoryResponse>>;
}

export function nextPuzzle(idToken: string, request: NextPuzzleRequest) {
    return axiosService.post<NextPuzzleResponse>(`/puzzle/next`, request, {
        headers: { Authorization: `Bearer ${idToken}` },
        functionName: 'nextPuzzle',
    });
}

export function getPuzzleHistory(idToken: string, request: GetPuzzleHistoryRequest) {
    return axiosService.get<GetPuzzleHistoryResponse>(`/puzzle/history`, {
        params: request,
        headers: { Authorization: `Bearer ${idToken}` },
        functionName: 'getPuzzleHistory',
    });
}

/**
 * Submits the results of a square color drill session.
 * @param request The request containing the session results.
 * @returns A promise that resolves to the response from the API.
 */
export function submitSquareColorSession(request: SubmitSquareColorSessionRequest) {
    return axiosService.post<SubmitSquareColorSessionResponse>(`/puzzle/square-color`, request, {
        functionName: 'submitSquareColorSession',
    });
}

/**
 * Fetches a random mate-in-one puzzle in the 800-1200 rating band.
 * @returns A promise that resolves to a puzzle the user must solve.
 */
export function getMateInOnePuzzle(): Promise<AxiosResponse<GetMateInOnePuzzleResponse>> {
    return axiosService.get<GetMateInOnePuzzleResponse>(`/puzzle/mate-in-one/next`, {
        functionName: 'getMateInOnePuzzle',
    });
}

/**
 * Submits the results of a mate-in-one drill session.
 * @param request The request containing the session results.
 * @returns A promise that resolves to the response from the API.
 */
export function submitMateInOneSession(
    request: SubmitMateInOneSessionRequest,
): Promise<AxiosResponse<SubmitMateInOneSessionResponse>> {
    return axiosService.post<SubmitMateInOneSessionResponse>(
        `/puzzle/mate-in-one/session`,
        request,
        { functionName: 'submitMateInOneSession' },
    );
}

/**
 * Fetches the next puzzle for a puzzle rush run.
 * @param request The search rating and the ids of puzzles already used in the run.
 * @returns A promise that resolves to the next puzzle.
 */
export function getPuzzleRushPuzzle(
    request: GetPuzzleRushPuzzleRequest,
): Promise<AxiosResponse<GetPuzzleRushPuzzleResponse>> {
    return axiosService.post<GetPuzzleRushPuzzleResponse>(`/puzzle/rush/next`, request, {
        functionName: 'getPuzzleRushPuzzle',
    });
}

/**
 * Submits a completed puzzle rush run.
 * @param request The request containing the run's attempts.
 * @returns A promise that resolves to the saved run.
 */
export function submitPuzzleRushSession(
    request: SubmitPuzzleRushSessionRequest,
): Promise<AxiosResponse<SubmitPuzzleRushSessionResponse>> {
    return axiosService.post<SubmitPuzzleRushSessionResponse>(`/puzzle/rush/session`, request, {
        functionName: 'submitPuzzleRushSession',
    });
}

/**
 * Fetches a user's puzzle rush bests. When `username` is provided, uses the
 * public endpoint so any profile's Dojo Rush best score can be displayed.
 * @param timeZone IANA timezone used to decide which week and day are current.
 * @param username Optional username to fetch bests for; defaults to the calling user.
 * @returns The all-time, weekly, and daily best solved-puzzle counts.
 */
export function getPuzzleRushSummary(
    timeZone: string,
    username?: string,
): Promise<AxiosResponse<GetPuzzleRushSummaryResponse>> {
    const url = username
        ? `/public/puzzle/rush/summary/${encodeURIComponent(username)}`
        : `/puzzle/rush/summary`;
    return axiosService.get<GetPuzzleRushSummaryResponse>(url, {
        params: { timeZone },
        functionName: 'getPuzzleRushSummary',
    });
}

/**
 * Fetches the Dojo puzzle rush leaderboard.
 * The monthly board is the current UTC month. `complete` is false while runs saved
 * before the leaderboard existed are still being added; call again until it is true.
 * @returns Every player's all-time and monthly high score, with completed-run counts.
 */
export function getPuzzleRushLeaderboard(): Promise<
    AxiosResponse<GetPuzzleRushLeaderboardResponse>
> {
    return axiosService.get<GetPuzzleRushLeaderboardResponse>(`/puzzle/rush/leaderboard`, {
        functionName: 'getPuzzleRushLeaderboard',
    });
}

/**
 * Fetches a single puzzle rush run belonging to the current user.
 * @param createdAt The createdAt timestamp of the run.
 * @returns A promise that resolves to the run.
 */
export function getPuzzleRushSession(
    createdAt: string,
): Promise<AxiosResponse<GetPuzzleRushSessionResponse>> {
    return axiosService.get<GetPuzzleRushSessionResponse>(
        `/puzzle/rush/session/${encodeURIComponent(createdAt)}`,
        { functionName: 'getPuzzleRushSession' },
    );
}

/**
 * Lists the current user's puzzle rush runs, most recent first.
 * @param request The optional pagination key.
 * @returns A promise that resolves to the runs.
 */
export function listPuzzleRushSessions(
    request: ListPuzzleRushSessionsRequest = {},
): Promise<AxiosResponse<ListPuzzleRushSessionsResponse>> {
    return axiosService.get<ListPuzzleRushSessionsResponse>(`/puzzle/rush/history`, {
        params: request,
        functionName: 'listPuzzleRushSessions',
    });
}

/**
 * Fetches the current user's saved Dojo Tactics Forger progress.
 * @returns The saved progress (null if never saved) and its version.
 */
export function getTacticsForgerProgress(): Promise<
    AxiosResponse<GetTacticsForgerProgressResponse>
> {
    return axiosService.get<GetTacticsForgerProgressResponse>(`/tactics-trainer/progress`, {
        functionName: 'getTacticsForgerProgress',
    });
}

/**
 * Saves the current user's Dojo Tactics Forger progress and leaderboard numbers.
 * Fails with 409 if another device saved since `baseVersion`.
 * @param request The progress, the version it is based on, and the leaderboard summary.
 * @returns The new version.
 */
export function saveTacticsForgerProgress(
    request: SaveTacticsForgerProgressRequest,
): Promise<AxiosResponse<SaveTacticsForgerProgressResponse>> {
    return axiosService.put<SaveTacticsForgerProgressResponse>(
        `/tactics-trainer/progress`,
        request,
        { functionName: 'saveTacticsForgerProgress' },
    );
}

/**
 * Fetches the Dojo Tactics Forger leaderboard: every player who has saved progress.
 * @returns All leaderboard rows.
 */
export function getTacticsForgerLeaderboard(): Promise<
    AxiosResponse<GetTacticsForgerLeaderboardResponse>
> {
    return axiosService.get<GetTacticsForgerLeaderboardResponse>(`/tactics-trainer/leaderboard`, {
        functionName: 'getTacticsForgerLeaderboard',
    });
}

/**
 * Saves the current user's thumbs up (1) or down (-1) on a Dojo Tactics Forger puzzle, or takes
 * it back (0).
 * @param request The puzzle, the vote, and where the puzzle is in the app.
 */
export function voteTacticsForgerPuzzle(request: VoteTacticsForgerPuzzleRequest) {
    return axiosService.put<Record<string, never>>(`/tactics-trainer/votes`, request, {
        functionName: 'voteTacticsForgerPuzzle',
    });
}

/**
 * Fetches the votes on every Dojo Tactics Forger puzzle that has any, and the user's own votes.
 * @returns Each voted puzzle's up and down votes, and the user's votes.
 */
export function getTacticsForgerPuzzleVotes(): Promise<
    AxiosResponse<GetTacticsForgerPuzzleVotesResponse>
> {
    return axiosService.get<GetTacticsForgerPuzzleVotesResponse>(`/tactics-trainer/votes`, {
        functionName: 'getTacticsForgerPuzzleVotes',
    });
}

/** Loads the latest Dojo Tactics Forger news feed items (set clears and rank-ups), newest first. */
export function getTacticsForgerFeed(
    request: GetTacticsForgerFeedRequest = {},
): Promise<AxiosResponse<GetTacticsForgerFeedResponse>> {
    return axiosService.get<GetTacticsForgerFeedResponse>(`/tactics-trainer/feed`, {
        params: request,
        functionName: 'getTacticsForgerFeed',
    });
}

/**
 * Removes a Dojo Tactics Forger puzzle from the app for everyone, or puts it back. Admins only.
 * Players' saved progress on the puzzle is kept.
 * @param request The puzzle, whether to remove it, and where it is in the app.
 */
export function removeTacticsForgerPuzzle(request: RemoveTacticsForgerPuzzleRequest) {
    return axiosService.put<Record<string, never>>(`/tactics-trainer/votes/removed`, request, {
        functionName: 'removeTacticsForgerPuzzle',
    });
}
