'use strict';

import { DeleteItemCommand, PutItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import {
    OpeningAccessRole,
    OpeningRepertoire,
    OpeningShare,
    repertoireShareKey,
} from '@jackstenglein/chess-dojo-common/src/openings/database';
import { dynamo, sharesTable } from './database';

/**
 * Syncs denormalized share rows after a repertoire access-map change.
 * Adds rows for new invitees and deletes rows for removed ones.
 */
export async function syncShareIndex(
    before: OpeningRepertoire,
    afterAccess: Record<string, OpeningAccessRole>,
): Promise<void> {
    const previous = before.access ?? {};
    const updatedAt = new Date().toISOString();

    for (const username of Object.keys(previous)) {
        if (!afterAccess[username]) {
            await deleteShareRow(username, before.owner, before.id);
        }
    }

    for (const [username, role] of Object.entries(afterAccess)) {
        if (!previous[username] || previous[username] !== role) {
            const share: OpeningShare = {
                username,
                repertoireKey: repertoireShareKey(before.owner, before.id),
                owner: before.owner,
                repertoireId: before.id,
                role,
                color: before.color,
                name: before.name,
                updatedAt,
            };
            await putShareRow(share);
        }
    }
}

/**
 * Updates denormalized `name` on every share row for the repertoire.
 */
export async function syncShareDenormName(repertoire: OpeningRepertoire): Promise<void> {
    const access = repertoire.access ?? {};
    const updatedAt = new Date().toISOString();
    for (const [username, role] of Object.entries(access)) {
        const share: OpeningShare = {
            username,
            repertoireKey: repertoireShareKey(repertoire.owner, repertoire.id),
            owner: repertoire.owner,
            repertoireId: repertoire.id,
            role,
            color: repertoire.color,
            name: repertoire.name,
            updatedAt,
        };
        await putShareRow(share);
    }
}

/**
 * Deletes every share-index row for the given repertoire (on delete).
 */
export async function deleteAllShareRows(repertoire: OpeningRepertoire): Promise<void> {
    for (const username of Object.keys(repertoire.access ?? {})) {
        await deleteShareRow(username, repertoire.owner, repertoire.id);
    }
}

async function putShareRow(share: OpeningShare): Promise<void> {
    await dynamo.send(
        new PutItemCommand({
            TableName: sharesTable,
            Item: marshall(share, { removeUndefinedValues: true }),
        }),
    );
}

async function deleteShareRow(username: string, owner: string, id: string): Promise<void> {
    await dynamo.send(
        new DeleteItemCommand({
            TableName: sharesTable,
            Key: {
                username: { S: username },
                repertoireKey: { S: repertoireShareKey(owner, id) },
            },
        }),
    );
}
