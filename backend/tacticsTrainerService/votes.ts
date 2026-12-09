import {
    DeleteItemCommand,
    PutItemCommand,
    ScanCommand,
    ScanCommandInput,
} from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import {
    GetTacticsForgerPuzzleVotesResponse,
    removeTacticsForgerPuzzleSchema,
    TacticsForgerPuzzleVotes,
    TacticsForgerRemovedPuzzle,
    voteTacticsForgerPuzzleSchema,
} from '@jackstenglein/chess-dojo-common/src/tacticsTrainer/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseEvent,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { dynamo, getUser } from '../directoryService/database';

/** One row per player per puzzle they voted on: their vote (1 or -1). */
export const tacticsForgerVotesTable = `${process.env.stage}-tactics-trainer-puzzle-votes`;

/**
 * Removed puzzles are kept in the same table, one row per puzzle under this username. Real
 * usernames never start with '#'.
 */
export const REMOVED_ROW = '#removed';

/** A stored vote, or (username REMOVED_ROW) an admin's removal of the puzzle. */
export interface VoteRow {
    puzzleId: string;
    username: string;
    vote: 1 | -1 | 0;
    key: string;
    rating: number;
    updatedAt: string;
    /** On a removal row: the admin who removed the puzzle. */
    removedBy?: string;
}

/**
 * Handles PUT /tactics-trainer/votes. Saves the caller's thumbs up (1) or down (-1) on a puzzle,
 * replacing any earlier vote, or removes it (0).
 * @param event The API Gateway proxy event.
 * @returns An empty success response.
 */
export const voteHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const request = parseEvent(event, voteTacticsForgerPuzzleSchema);
        if (request.vote === 0) {
            await dynamo.send(
                new DeleteItemCommand({
                    TableName: tacticsForgerVotesTable,
                    Key: { puzzleId: { S: request.puzzleId }, username: { S: username } },
                }),
            );
        } else {
            const row: VoteRow = {
                puzzleId: request.puzzleId,
                username,
                vote: request.vote,
                key: request.key,
                rating: request.rating,
                updatedAt: new Date().toISOString(),
            };
            await dynamo.send(
                new PutItemCommand({ TableName: tacticsForgerVotesTable, Item: marshall(row) }),
            );
        }
        return success({});
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * Handles PUT /tactics-trainer/votes/removed. Lets an admin take a puzzle out of the app for
 * everyone, or put it back. Players' saved progress on the puzzle is not touched.
 * @param event The API Gateway proxy event.
 * @returns An empty success response.
 */
export const removeHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const request = parseEvent(event, removeTacticsForgerPuzzleSchema);
        const user = await getUser(username);
        if (!user.isAdmin) {
            throw new ApiError({
                statusCode: 403,
                publicMessage: 'You must be an admin to remove puzzles',
            });
        }
        if (request.removed) {
            const row: VoteRow = {
                puzzleId: request.puzzleId,
                username: REMOVED_ROW,
                vote: 0,
                key: request.key,
                rating: request.rating,
                updatedAt: new Date().toISOString(),
                removedBy: username,
            };
            await dynamo.send(
                new PutItemCommand({ TableName: tacticsForgerVotesTable, Item: marshall(row) }),
            );
        } else {
            await dynamo.send(
                new DeleteItemCommand({
                    TableName: tacticsForgerVotesTable,
                    Key: { puzzleId: { S: request.puzzleId }, username: { S: REMOVED_ROW } },
                }),
            );
        }
        return success({});
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * Handles GET /tactics-trainer/votes. Returns the up and down votes on every puzzle that has any,
 * and the caller's own votes, for the Top Puzzles tab and the thumbs buttons.
 * @param event The API Gateway proxy event.
 * @returns Every voted puzzle's totals and the caller's votes.
 */
export const getHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const rows: VoteRow[] = [];
        let startKey: ScanCommandInput['ExclusiveStartKey'];
        do {
            const output = await dynamo.send(
                new ScanCommand({
                    TableName: tacticsForgerVotesTable,
                    ExclusiveStartKey: startKey,
                }),
            );
            for (const item of output.Items ?? []) rows.push(unmarshall(item) as VoteRow);
            startKey = output.LastEvaluatedKey;
        } while (startKey);
        return success(tallyVotes(rows, username));
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * Adds up stored votes per puzzle and picks out one player's own votes.
 * @param rows Every stored vote.
 * @param username The player whose votes go in `mine`.
 * @returns Each voted puzzle's totals and the player's votes.
 */
export function tallyVotes(rows: VoteRow[], username: string): GetTacticsForgerPuzzleVotesResponse {
    const byPuzzle = new Map<string, TacticsForgerPuzzleVotes>();
    const mine: Record<string, 1 | -1> = {};
    const removed: TacticsForgerRemovedPuzzle[] = [];
    for (const row of rows) {
        if (row.username === REMOVED_ROW) {
            removed.push({
                puzzleId: row.puzzleId,
                key: row.key,
                rating: row.rating,
                removedAt: row.updatedAt,
                removedBy: row.removedBy ?? '',
            });
        }
    }
    const gone = new Set(removed.map((r) => r.puzzleId));
    for (const row of rows) {
        if (row.username === REMOVED_ROW || row.vote === 0) continue;
        const p = byPuzzle.get(row.puzzleId) ?? {
            puzzleId: row.puzzleId,
            key: row.key,
            rating: row.rating,
            up: 0,
            down: 0,
        };
        if (row.vote === 1) p.up++;
        else if (row.vote === -1) p.down++;
        byPuzzle.set(row.puzzleId, p);
        if (row.username === username) mine[row.puzzleId] = row.vote;
    }
    return {
        puzzles: [...byPuzzle.values()].filter((p) => p.up + p.down > 0 && !gone.has(p.puzzleId)),
        mine,
        removed,
    };
}
