import { RoundRobinRegisterRequest } from '@jackstenglein/chess-dojo-common/src/roundRobin/api';
import axios from 'axios';
import { ApiError } from '../directoryService/api';
import { getSecret } from './secret';

const USER_AGENT = 'ChessDojo (https://www.chessdojo.club)';
const REQUEST_TIMEOUT_MS = 5000;
const MAX_ATTEMPTS = 2;
const RETRY_DELAY_MS = 500;

let lichessToken: string | undefined;

/**
 * Returns ChessDojo's Lichess API token, or undefined if it is not available.
 * A missing token is not fatal: the request continues anonymously.
 */
async function getLichessToken(): Promise<string | undefined> {
    if (!lichessToken) {
        try {
            lichessToken = await getSecret(`chess-dojo-${process.env.stage}-lichessApiToken`);
        } catch (err) {
            console.error('Failed to get the Lichess API token: ', err);
        }
    }
    return lichessToken;
}

/**
 * Fetches a player's public data, retrying once if the site has a temporary failure.
 * @param site The name of the site, used in error messages.
 * @param username The username being looked up.
 * @param url The URL to fetch.
 * @param token The API token to send, if any. If the site rejects it, the request is
 * sent again without it.
 * @returns The player's data.
 */
async function fetchPlayer<T>(
    site: string,
    username: string,
    url: string,
    token?: string,
): Promise<T> {
    let reason = '';
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        let status: number | undefined;
        try {
            const response = await axios.get<T>(url, {
                timeout: REQUEST_TIMEOUT_MS,
                headers: {
                    'User-Agent': USER_AGENT,
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
            });
            return response.data;
        } catch (err) {
            // Only the status and message are kept, because the full error contains the token.
            status = axios.isAxiosError(err) ? err.response?.status : undefined;
            reason = `${site} lookup failed with status ${status}: ${err instanceof Error ? err.message : 'unknown error'}`;
            console.error(reason);
        }

        if (status === 404) {
            throw new ApiError({
                statusCode: 400,
                publicMessage: `Unable to find ${site} username "${username}"`,
                privateMessage: reason,
            });
        }
        if (status === 401 && token) {
            token = undefined;
            continue;
        }
        if (status && status < 500) {
            // Trying again right away does not help with a rate limit or a refusal.
            break;
        }
        if (attempt < MAX_ATTEMPTS) {
            await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
        }
    }

    throw new ApiError({
        statusCode: 503,
        publicMessage: `${site} is not responding right now. Please try again in a few minutes.`,
        privateMessage: reason,
    });
}

/**
 * Checks that the Chess.com and Lichess usernames in the request are
 * valid.
 * @param request The request to validate.
 */
export async function validateUsernames({
    chesscomUsername,
    lichessUsername,
}: Pick<RoundRobinRegisterRequest, 'chesscomUsername' | 'lichessUsername'>) {
    await fetchPlayer(
        'Chess.com',
        chesscomUsername,
        `https://api.chess.com/pub/player/${encodeURIComponent(chesscomUsername)}/stats`,
    );

    const lichessPlayer = await fetchPlayer<{ disabled?: boolean; tosViolation?: boolean }>(
        'Lichess',
        lichessUsername,
        `https://lichess.org/api/user/${encodeURIComponent(lichessUsername)}`,
        await getLichessToken(),
    );
    if (lichessPlayer.disabled) {
        throw new ApiError({
            statusCode: 400,
            publicMessage: `Lichess account "${lichessUsername}" is disabled`,
        });
    }
    if (lichessPlayer.tosViolation) {
        throw new ApiError({
            statusCode: 400,
            publicMessage: `Lichess account "${lichessUsername}" has a TOS violation`,
        });
    }
}
