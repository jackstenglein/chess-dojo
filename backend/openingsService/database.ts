'use strict';

import { GetItemCommand, QueryCommand, QueryCommandOutput } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import {
    OpeningColor,
    OpeningRepertoire,
    OpeningRepertoireSchema,
    OpeningRepertoireSummary,
    OpeningShare,
    OpeningShareSchema,
    ownerColorKey,
} from '@jackstenglein/chess-dojo-common/src/openings/database';
import * as z from 'zod';
import { UpdateItemBuilder, attributeExists, dynamo, getUser } from '../directoryService/database';
import { readRepertoirePgn, writeRepertoirePgn } from './pgnStorage';

export { dynamo, getUser };

/** Dynamo table for opening repertoires (`owner` + `id`). */
export const repertoiresTable = `${process.env.stage}-openings-repertoires`;

/** GSI for listing / summing move budgets by owner + color. */
export const ownerColorIndex = 'OwnerColorIndex';

/** Denormalized share index (`username` + `repertoireKey`). */
export const sharesTable = `${process.env.stage}-openings-shares`;

/** SRS cards keyed by repertoire (`pk` + `fen`). */
export const srsTable = `${process.env.stage}-openings-srs`;

/** Users table (subscription / entitlements lookups). */
export const USER_TABLE = `${process.env.stage}-users`;

/**
 * Dynamo item for a repertoire. `pgn` is optional because new writes keep the
 * tree in S3; legacy items still carry the full PGN until they are migrated.
 */
export const StoredOpeningRepertoireSchema = OpeningRepertoireSchema.extend({
    pgn: z.string().optional(),
    /** True when the PGN lives in S3 rather than on this item. */
    pgnInS3: z.boolean().optional(),
});

/** A repertoire row as stored in DynamoDB. */
export type StoredOpeningRepertoire = z.output<typeof StoredOpeningRepertoireSchema>;

/** Options for loading a repertoire's PGN. */
export interface FetchRepertoireOptions {
    /**
     * When true, copy a legacy Dynamo PGN into S3 and drop it from the item.
     * Use on authenticated reads and writes. Public gets leave the item unchanged.
     */
    migrate?: boolean;
}

/**
 * Parses a Dynamo repertoire item, defaulting a missing PGN to empty so list
 * endpoints keep working after the tree moves to S3.
 */
export function parseStoredRepertoire(item: Record<string, unknown>): StoredOpeningRepertoire {
    return StoredOpeningRepertoireSchema.parse(item);
}

/**
 * Builds the API repertoire object. `pgn` is always present for clients.
 */
export function toApiRepertoire(stored: StoredOpeningRepertoire, pgn: string): OpeningRepertoire {
    const { pgnInS3: _pgnInS3, ...rest } = stored;
    return OpeningRepertoireSchema.parse({ ...rest, pgn });
}

/**
 * Loads PGN for a stored repertoire: S3 when `pgnInS3` is set, otherwise the
 * legacy Dynamo attribute.
 */
export async function loadRepertoirePgn(stored: StoredOpeningRepertoire): Promise<string> {
    if (stored.pgnInS3) {
        const fromS3 = await readRepertoirePgn(stored.owner, stored.id);
        if (fromS3 !== undefined) {
            return fromS3;
        }
        return stored.pgn ?? '';
    }
    return stored.pgn ?? '';
}

/**
 * Copies a legacy Dynamo PGN into S3 and removes it from the item.
 * Failures are logged and ignored so a missing bucket cannot break reads.
 */
export async function migrateRepertoirePgn(
    stored: StoredOpeningRepertoire,
    pgn: string,
): Promise<void> {
    if (stored.pgnInS3) {
        return;
    }
    try {
        await writeRepertoirePgn(stored.owner, stored.id, pgn);
        await dynamo.send(
            new UpdateItemBuilder()
                .key('owner', stored.owner)
                .key('id', stored.id)
                .set('pgnInS3', true)
                .remove('pgn')
                .condition(attributeExists('id'))
                .table(repertoiresTable)
                .build(),
        );
        stored.pgnInS3 = true;
        stored.pgn = undefined;
    } catch (err) {
        console.error('Failed to migrate repertoire PGN to S3', stored.owner, stored.id, err);
    }
}

/**
 * Fetches a repertoire by owner + id without loading S3. `pgn` is empty unless
 * the item still stores a legacy tree.
 */
export async function fetchRepertoireMetadata(
    owner: string,
    id: string,
): Promise<StoredOpeningRepertoire | undefined> {
    const output = await dynamo.send(
        new GetItemCommand({
            Key: {
                owner: { S: owner },
                id: { S: id },
            },
            TableName: repertoiresTable,
        }),
    );
    if (!output.Item) {
        return undefined;
    }
    return parseStoredRepertoire(unmarshall(output.Item));
}

/**
 * Fetches a repertoire by owner + id, or undefined if missing.
 * Always returns a client-facing repertoire with `pgn` filled in.
 */
export async function fetchRepertoire(
    owner: string,
    id: string,
    options?: FetchRepertoireOptions,
): Promise<OpeningRepertoire | undefined> {
    const stored = await fetchRepertoireMetadata(owner, id);
    if (!stored) {
        return undefined;
    }
    const pgn = await loadRepertoirePgn(stored);
    if (options?.migrate) {
        await migrateRepertoirePgn(stored, pgn);
    }
    return toApiRepertoire(stored, pgn);
}

/**
 * Lists owned repertoires, optionally filtered by color via OwnerColorIndex.
 * Does not load S3; list callers only need summary fields.
 */
export async function listOwnedRepertoires(
    owner: string,
    color?: OpeningColor,
): Promise<OpeningRepertoire[]> {
    const items: OpeningRepertoire[] = [];
    let startKey: Record<string, any> | undefined;

    do {
        const output: QueryCommandOutput = await dynamo.send(
            new QueryCommand(
                color
                    ? {
                          TableName: repertoiresTable,
                          IndexName: ownerColorIndex,
                          KeyConditionExpression: 'ownerColor = :ownerColor',
                          ExpressionAttributeValues: {
                              ':ownerColor': { S: ownerColorKey(owner, color) },
                          },
                          ExclusiveStartKey: startKey,
                      }
                    : {
                          TableName: repertoiresTable,
                          KeyConditionExpression: '#owner = :owner',
                          ExpressionAttributeNames: { '#owner': 'owner' },
                          ExpressionAttributeValues: { ':owner': { S: owner } },
                          ExclusiveStartKey: startKey,
                      },
            ),
        );
        for (const item of output.Items ?? []) {
            const stored = parseStoredRepertoire(unmarshall(item));
            items.push(toApiRepertoire(stored, stored.pgn ?? ''));
        }
        startKey = output.LastEvaluatedKey;
    } while (startKey);

    return items;
}

/**
 * Sums `moveCount` across all owned repertoires for a color (budget GSI).
 */
export async function sumColorMoveCount(owner: string, color: OpeningColor): Promise<number> {
    const repertoires = await listOwnedRepertoires(owner, color);
    return repertoires.reduce((sum, r) => sum + r.moveCount, 0);
}

/**
 * Lists share-index rows for an invitee.
 */
export async function listSharesForUser(username: string): Promise<OpeningShare[]> {
    const items: OpeningShare[] = [];
    let startKey: Record<string, any> | undefined;

    do {
        const output: QueryCommandOutput = await dynamo.send(
            new QueryCommand({
                TableName: sharesTable,
                KeyConditionExpression: 'username = :username',
                ExpressionAttributeValues: { ':username': { S: username } },
                ExclusiveStartKey: startKey,
            }),
        );
        for (const item of output.Items ?? []) {
            items.push(OpeningShareSchema.parse(unmarshall(item)));
        }
        startKey = output.LastEvaluatedKey;
    } while (startKey);

    return items;
}

/** Picks list/summary fields from a full repertoire. */
export function toSummary(repertoire: OpeningRepertoire): OpeningRepertoireSummary {
    return {
        owner: repertoire.owner,
        id: repertoire.id,
        name: repertoire.name,
        color: repertoire.color,
        active: repertoire.active,
        visibility: repertoire.visibility,
        moveCount: repertoire.moveCount,
        coverage: repertoire.coverage,
        coverageSummary: repertoire.coverageSummary,
        trainingPlan: repertoire.trainingPlan,
        createdAt: repertoire.createdAt,
        updatedAt: repertoire.updatedAt,
    };
}
