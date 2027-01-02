'use strict';

import {
    DeleteObjectCommand,
    GetObjectCommand,
    NoSuchKey,
    PutObjectCommand,
    S3Client,
} from '@aws-sdk/client-s3';

const s3 = new S3Client({ region: 'us-east-1' });

/** Bucket that holds repertoire PGN trees, keyed by owner and id. */
export function openingsBucket(): string {
    return process.env.openingsBucket ?? '';
}

/**
 * S3 object key for a repertoire PGN.
 * Owner is encoded so Cognito usernames stay a single path segment.
 */
export function repertoirePgnKey(owner: string, id: string): string {
    return `repertoires/${encodeURIComponent(owner)}/${id}.pgn`;
}

/**
 * Reads a repertoire PGN from S3, or undefined when the object is missing.
 */
export async function readRepertoirePgn(owner: string, id: string): Promise<string | undefined> {
    try {
        const output = await s3.send(
            new GetObjectCommand({
                Bucket: openingsBucket(),
                Key: repertoirePgnKey(owner, id),
            }),
        );
        return (await output.Body?.transformToString()) ?? '';
    } catch (err) {
        if (isMissingObject(err)) {
            return undefined;
        }
        throw err;
    }
}

/** Writes a repertoire PGN to S3, replacing any previous tree. */
export async function writeRepertoirePgn(owner: string, id: string, pgn: string): Promise<void> {
    await s3.send(
        new PutObjectCommand({
            Bucket: openingsBucket(),
            Key: repertoirePgnKey(owner, id),
            Body: pgn,
            ContentType: 'application/x-chess-pgn; charset=utf-8',
        }),
    );
}

/** Deletes a repertoire PGN from S3. Missing objects are ignored. */
export async function deleteRepertoirePgn(owner: string, id: string): Promise<void> {
    try {
        await s3.send(
            new DeleteObjectCommand({
                Bucket: openingsBucket(),
                Key: repertoirePgnKey(owner, id),
            }),
        );
    } catch (err) {
        if (!isMissingObject(err)) {
            throw err;
        }
    }
}

function isMissingObject(err: unknown): boolean {
    return (
        err instanceof NoSuchKey ||
        (typeof err === 'object' &&
            err !== null &&
            'name' in err &&
            (err.name === 'NoSuchKey' || err.name === 'NotFound'))
    );
}
