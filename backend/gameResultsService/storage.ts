import { GetObjectCommand, NoSuchKey, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import {
    GameResultPlatform,
    StoredGameResult,
} from '@jackstenglein/chess-dojo-common/src/gameResults/api';
import { gunzipSync, gzipSync } from 'zlib';

/**
 * Bucket layout, one set of files per linked account (usernames lowercased):
 * - `results/<platform>/<username>.json.gz`: the account's results (StoredAccount).
 * - `status/<platform>/<username>.json`: whether an import is running (ImportStatus).
 * - `games/<platform>/<username>/…`: reserved for full games (PGN with clocks) if they are
 *   stored later; each result keeps the platform's game id so they can be fetched by id.
 */
const bucket = process.env.gameResultsBucket ?? '';
const s3 = new S3Client({ region: 'us-east-1' });

/** An account's stored results and how far the import has got. */
export interface StoredAccount {
    version: 1;
    platform: GameResultPlatform;
    /** The username as the member entered it. */
    username: string;
    /** Rapid and classical games, oldest first. */
    results: StoredGameResult[];
    /**
     * Where the next import continues from (Unix ms). Lichess: the creation time of the newest
     * imported game. Chess.com: the end time of the newest imported game.
     */
    cursor: number;
    /** Whether the whole history has been imported at least once. */
    complete: boolean;
    /** When the results were last brought fully up to date (ISO 8601). */
    updatedAt?: string;
}

/** Whether an import is running for an account, and how the last one failed. */
export interface ImportStatus {
    /** When the running import started (Unix ms), if one is running. */
    importingSince?: number;
    lastError?: string;
    /** When the last import failed (Unix ms). */
    lastErrorAt?: number;
}

function accountKey(kind: 'results' | 'status', platform: GameResultPlatform, username: string) {
    const name = encodeURIComponent(username.toLowerCase());
    return kind === 'results'
        ? `results/${platform}/${name}.json.gz`
        : `status/${platform}/${name}.json`;
}

async function readObject(key: string): Promise<Uint8Array | undefined> {
    try {
        const output = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        return await output.Body?.transformToByteArray();
    } catch (err) {
        if (err instanceof NoSuchKey) return undefined;
        throw err;
    }
}

/** Reads an account's stored results, or undefined before the first import. */
export async function readAccount(
    platform: GameResultPlatform,
    username: string,
): Promise<StoredAccount | undefined> {
    const body = await readObject(accountKey('results', platform, username));
    if (!body) return undefined;
    return JSON.parse(gunzipSync(body).toString('utf8')) as StoredAccount;
}

/** Saves an account's results. */
export async function writeAccount(account: StoredAccount): Promise<void> {
    await s3.send(
        new PutObjectCommand({
            Bucket: bucket,
            Key: accountKey('results', account.platform, account.username),
            Body: gzipSync(JSON.stringify(account)),
            ContentType: 'application/json',
            ContentEncoding: 'gzip',
        }),
    );
}

/** Reads an account's import status (empty when no import has ever run). */
export async function readStatus(
    platform: GameResultPlatform,
    username: string,
): Promise<ImportStatus> {
    const body = await readObject(accountKey('status', platform, username));
    return body ? (JSON.parse(Buffer.from(body).toString('utf8')) as ImportStatus) : {};
}

/** Saves an account's import status. */
export async function writeStatus(
    platform: GameResultPlatform,
    username: string,
    status: ImportStatus,
): Promise<void> {
    await s3.send(
        new PutObjectCommand({
            Bucket: bucket,
            Key: accountKey('status', platform, username),
            Body: JSON.stringify(status),
            ContentType: 'application/json',
        }),
    );
}
