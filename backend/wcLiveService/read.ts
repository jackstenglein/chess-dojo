import {
    buildRoster,
    combineLeaderboards,
    scoreGuesses,
    WcEvalsResponse,
    WcLeaderboard,
    WcLeaderboardEntry,
    WcOverallLeaderboard,
    WcRoundRequestSchema,
} from '@jackstenglein/chess-dojo-common/src/wcLive/api';
import { currentTestRoundId } from '@jackstenglein/chess-dojo-common/src/wcLive/testGame';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    errToApiGatewayProxyResultV2,
    parsePathParameters,
    requireUserInfo,
} from '../directoryService/api';
import { getGuesses, isLocal, listEvals, listGuesses, listRoster, ok } from './database';
import { getRoundState, listMatchRoundIds, requireMatchRound } from './lichess';

/**
 * Every viewer polls the evals and the leaderboard, so each Lambda instance
 * answers from memory for a few seconds before reading the table again.
 */
const EVALS_TTL_MS = 2000;
const LEADERBOARD_TTL_MS = 15000;
/** The overall leaderboard reads every game of the match, so it is kept a minute. */
const OVERALL_TTL_MS = 60_000;

const evalsCache = new Map<string, { at: number; response: WcEvalsResponse }>();
const leaderboardCache = new Map<string, { at: number; leaderboard: WcLeaderboard }>();
let overallCache: { at: number; leaderboard: WcOverallLeaderboard } | undefined;

/**
 * GET /public/wc-live/rounds/{roundId}/evals: the roster and every sensei eval
 * in the game, in one call since the page polls it.
 */
export const evals: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { roundId } = parsePathParameters(event, WcRoundRequestSchema);
        const cached = evalsCache.get(roundId);
        if (cached && Date.now() - cached.at < EVALS_TTL_MS) {
            return ok(cached.response);
        }
        // Every viewer polls this, so it is also where the server notices new
        // moves quickly and records when each came in, for the guess timing.
        await getRoundState(roundId);
        const [list, saved] = await Promise.all([listEvals(roundId), listRoster()]);
        const response: WcEvalsResponse = { roundId, roster: buildRoster(saved), evals: list };
        evalsCache.set(roundId, { at: Date.now(), response });
        return ok(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/** GET /public/wc-live/rounds/{roundId}/leaderboard: "Who's a GM today" for one game. */
export const leaderboard: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { roundId } = parsePathParameters(event, WcRoundRequestSchema);
        const cached = leaderboardCache.get(roundId);
        if (cached && Date.now() - cached.at < LEADERBOARD_TTL_MS) {
            return ok(cached.leaderboard);
        }
        const state = await getRoundState(roundId);
        const all = await listGuesses(roundId);
        const result: WcLeaderboard = {
            roundId,
            plies: state.played.length,
            entries: scoreGuesses(state.played, all),
            updatedAt: new Date().toISOString(),
        };
        leaderboardCache.set(roundId, { at: Date.now(), leaderboard: result });
        return ok(result);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/** One game's right guesses, or none if the game can't be read (not started yet). */
async function gameEntries(roundId: string): Promise<WcLeaderboardEntry[]> {
    try {
        const [state, all] = await Promise.all([getRoundState(roundId), listGuesses(roundId)]);
        return scoreGuesses(state.played, all);
    } catch {
        return [];
    }
}

/**
 * GET /public/wc-live/leaderboard: "Who's a GM today" over the whole match,
 * every game's right guesses added up. On a laptop (wc-live:local) it also
 * counts the test game running now, so it can be tried out.
 */
export const overallLeaderboard: APIGatewayProxyHandlerV2 = async () => {
    try {
        if (overallCache && Date.now() - overallCache.at < OVERALL_TTL_MS) {
            return ok(overallCache.leaderboard);
        }
        const roundIds = await listMatchRoundIds().catch(() => [] as string[]);
        if (isLocal) {
            roundIds.push(currentTestRoundId(Date.now()));
        }
        const boards = (await Promise.all(roundIds.map(gameEntries))).filter((b) => b.length > 0);
        const leaderboard: WcOverallLeaderboard = {
            games: boards.length,
            entries: combineLeaderboards(boards),
            updatedAt: new Date().toISOString(),
        };
        overallCache = { at: Date.now(), leaderboard };
        return ok(leaderboard);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/** GET /wc-live/rounds/{roundId}/guesses: the caller's own guesses for one game. */
export const myGuesses: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const { roundId } = parsePathParameters(event, WcRoundRequestSchema);
        await requireMatchRound(roundId);
        return ok(await getGuesses(roundId, username));
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
