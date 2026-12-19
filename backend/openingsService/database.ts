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
import { dynamo, getUser } from '../directoryService/database';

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
 * Fetches a repertoire by owner + id, or undefined if missing.
 */
export async function fetchRepertoire(
    owner: string,
    id: string,
): Promise<OpeningRepertoire | undefined> {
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
    return OpeningRepertoireSchema.parse(unmarshall(output.Item));
}

/**
 * Lists owned repertoires, optionally filtered by color via OwnerColorIndex.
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
            items.push(OpeningRepertoireSchema.parse(unmarshall(item)));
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
