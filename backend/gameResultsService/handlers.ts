import { GetItemCommand } from '@aws-sdk/client-dynamodb';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { RatingSystem } from '@jackstenglein/chess-dojo-common/src/database/ratingSystem';
import {
    GameResultPlatform,
    GameResultsStatus,
    GetGameResultsResponse,
    PlatformGameResults,
} from '@jackstenglein/chess-dojo-common/src/gameResults/api';
import {
    APIGatewayProxyEventV2,
    APIGatewayProxyHandlerV2,
    APIGatewayProxyResultV2,
    Handler,
} from 'aws-lambda';
import { gzipSync } from 'zlib';
import { ApiError, errToApiGatewayProxyResultV2, requireUserInfo } from '../directoryService/api';
import { dynamo, USER_TABLE } from '../directoryService/database';
import { mergeResults } from './convert';
import { AccountNotFoundError, importChesscom, importLichess, RateLimitedError } from './platforms';
import {
    ImportStatus,
    readAccount,
    readStatus,
    StoredAccount,
    writeAccount,
    writeStatus,
} from './storage';

const PLATFORMS: GameResultPlatform[] = [RatingSystem.Lichess, RatingSystem.Chesscom];

/** Stored results older than this are refreshed when the tab is opened. */
export const REFRESH_AFTER_MS = 15 * 60 * 1000;
/** An import that started longer ago than this is treated as dead (Lambda runs ≤ 15 min). */
export const IMPORT_LOCK_MS = 16 * 60 * 1000;
/** After a failed import, wait this long before trying again. */
export const RETRY_AFTER_ERROR_MS = 10 * 60 * 1000;
/** Each import run stops and hands over to a new run after this long. */
const RUN_BUDGET_MS = 12 * 60 * 1000;

const lambda = new LambdaClient({ region: 'us-east-1' });

/** The event the import function is invoked with. */
interface ImportEvent {
    platform: GameResultPlatform;
    username: string;
}

/**
 * Decides whether to start an import for an account when its results are read.
 * @param account The stored results, if any.
 * @param status The account's import status.
 * @param now The current time (Unix ms).
 */
export function shouldStartImport(
    account: StoredAccount | undefined,
    status: ImportStatus,
    now: number,
): boolean {
    if (status.importingSince && now - status.importingSince < IMPORT_LOCK_MS) return false;
    if (status.lastErrorAt && now - status.lastErrorAt < RETRY_AFTER_ERROR_MS) return false;
    if (!account || !account.complete || !account.updatedAt) return true;
    return now - Date.parse(account.updatedAt) >= REFRESH_AFTER_MS;
}

/**
 * The status shown for an account.
 * @param account The stored results, if any.
 * @param status The account's import status.
 * @param importing Whether an import is running.
 */
export function displayStatus(
    account: StoredAccount | undefined,
    status: ImportStatus,
    importing: boolean,
): GameResultsStatus {
    if (importing) return 'importing';
    if (account?.complete) return 'ready';
    return status.lastError ? 'error' : 'importing';
}

/**
 * The account name of a linked rating the caller may see: hidden accounts are shown only to
 * the member who linked them.
 * @param rating The member's rating entry for a platform.
 * @param caller The username of the member making the request.
 * @param owner The username of the member whose results are requested.
 */
export function visibleAccountName(
    rating: { username?: string; hideUsername?: boolean } | undefined,
    caller: string,
    owner: string,
): string | undefined {
    const name = rating?.username?.trim();
    if (!name || (rating?.hideUsername && caller !== owner)) return undefined;
    return name;
}

/**
 * A 200 JSON response, gzipped when the client accepts it (results of thousands of games are
 * several hundred KB uncompressed, and API Gateway does not compress responses). Unlike
 * success(), the body is not logged.
 */
export function jsonResponse(
    event: APIGatewayProxyEventV2,
    value: unknown,
): APIGatewayProxyResultV2 {
    const body = JSON.stringify(value);
    const acceptEncoding = event.headers?.['accept-encoding'] ?? '';
    if (/\bgzip\b/.test(acceptEncoding)) {
        return {
            statusCode: 200,
            headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' },
            isBase64Encoded: true,
            body: gzipSync(body).toString('base64'),
        };
    }
    return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body };
}

async function startImport(event: ImportEvent, now: number) {
    await writeStatus(event.platform, event.username, { importingSince: now });
    await lambda.send(
        new InvokeCommand({
            FunctionName: process.env.importFunctionName,
            InvocationType: 'Event',
            Payload: Buffer.from(JSON.stringify(event)),
        }),
    );
}

/**
 * Handles GET /game-results/{username}. Returns the stored rapid and classical results of the
 * member's linked Lichess and Chess.com accounts (hidden accounts only to the member), and
 * starts a background import when they are missing or out of date.
 */
export const getHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const caller = requireUserInfo(event).username;
        const username = event.pathParameters?.username;
        if (!username) {
            throw new ApiError({ statusCode: 400, publicMessage: 'username is required' });
        }

        const output = await dynamo.send(
            new GetItemCommand({
                TableName: USER_TABLE,
                Key: { username: { S: username } },
                ProjectionExpression: 'ratings',
            }),
        );
        if (!output.Item) {
            throw new ApiError({ statusCode: 404, publicMessage: 'user not found' });
        }
        const ratings = (unmarshall(output.Item).ratings ?? {}) as Record<
            string,
            { username?: string; hideUsername?: boolean } | undefined
        >;

        const now = Date.now();
        const platforms = await Promise.all(
            PLATFORMS.map(async (platform): Promise<PlatformGameResults | undefined> => {
                const accountName = visibleAccountName(ratings[platform], caller, username);
                if (!accountName) {
                    return undefined;
                }
                const [account, status] = await Promise.all([
                    readAccount(platform, accountName),
                    readStatus(platform, accountName),
                ]);
                let importing =
                    !!status.importingSince && now - status.importingSince < IMPORT_LOCK_MS;
                if (shouldStartImport(account, status, now)) {
                    await startImport({ platform, username: accountName }, now);
                    importing = true;
                }
                return {
                    platform,
                    username: accountName,
                    status: displayStatus(account, status, importing),
                    updatedAt: account?.updatedAt,
                    results: account?.results ?? [],
                };
            }),
        );

        const response: GetGameResultsResponse = {
            platforms: platforms.filter((p): p is PlatformGameResults => !!p),
        };
        return jsonResponse(event, response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * Imports an account's new games and saves them as they arrive. Runs in the background;
 * if the history is too long for one run it starts another run to continue.
 */
export const importHandler: Handler<ImportEvent> = async (event) => {
    const { platform, username } = event;
    const started = Date.now();
    let account: StoredAccount = (await readAccount(platform, username)) ?? {
        version: 1,
        platform,
        username,
        results: [],
        cursor: 0,
        complete: false,
    };

    const callbacks = {
        onBatch: async (batch: { results: StoredAccount['results']; cursor: number }) => {
            account = {
                ...account,
                username,
                results: mergeResults(account.results, batch.results),
                cursor: Math.max(account.cursor, batch.cursor),
            };
            await writeAccount(account);
        },
        shouldStop: () => Date.now() - started > RUN_BUDGET_MS,
    };

    try {
        const importer = platform === RatingSystem.Lichess ? importLichess : importChesscom;
        const finished = await importer(username, account.cursor, callbacks);
        if (!finished) {
            console.log(
                'Continuing %s %s in a new run at cursor %d',
                platform,
                username,
                account.cursor,
            );
            await startImport(event, Date.now());
            return;
        }
        account = { ...account, complete: true, updatedAt: new Date().toISOString() };
        await writeAccount(account);
        await writeStatus(platform, username, {});
        console.log('Imported %s %s: %d results', platform, username, account.results.length);
    } catch (err) {
        console.error('Import of %s %s failed: ', platform, username, err);
        let message = 'import failed';
        if (err instanceof RateLimitedError) message = 'rate limited';
        else if (err instanceof AccountNotFoundError) message = 'account not found';
        await writeStatus(platform, username, { lastError: message, lastErrorAt: Date.now() });
    }
};
