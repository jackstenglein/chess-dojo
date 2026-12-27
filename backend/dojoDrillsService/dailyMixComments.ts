import {
    ConditionalCheckFailedException,
    DeleteItemCommand,
    PutItemCommand,
    UpdateItemCommand,
} from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import {
    DAILY_MIX_SIZE,
    GetDailyMixSetRequest,
    getDailyMixSetSchema,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import {
    createDailyMixCommentSchema,
    DailyMixComment,
    DailyMixReaction,
    deleteDailyMixCommentSchema,
    reactToDailyMixCommentSchema,
    sortDailyMixComments,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMixComments';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { randomUUID } from 'crypto';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseBody,
    parsePathParameters,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { dynamo, getUser } from '../directoryService/database';
import { StoredEntry } from './dailyMixCore';
import { dailyMixTable, entryKey, get, query, setKeyOf } from './dailyMixTable';

/** Comments are saved in the Daily Mix table, as `COMMENTS#<date>#<level>` / `<id>`. */
const commentKey = (set: GetDailyMixSetRequest, id: string) => ({
    pk: { S: `COMMENTS#${setKeyOf(set)}` },
    sk: { S: id },
});

/** Returns only the fields of a comment. */
const toComment = (item: DailyMixComment): DailyMixComment => ({
    id: item.id,
    username: item.username,
    displayName: item.displayName,
    cohort: item.cohort,
    text: item.text,
    createdAt: item.createdAt,
    reactions: item.reactions,
});

/**
 * Handles GET /public/dojo-drills/daily-mix/comments/{date}/{level}. Returns the comments on a
 * set, best first. The page only asks for them once the set is finished.
 * @param event The API Gateway proxy event.
 */
export const listHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const set = parsePathParameters(event, getDailyMixSetSchema);
        const items = await query<DailyMixComment>({
            KeyConditionExpression: 'pk = :pk',
            ExpressionAttributeValues: { ':pk': commentKey(set, '').pk },
        });
        return success({ comments: sortDailyMixComments(items.map(toComment)) });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * Handles POST /dojo-drills/daily-mix/comments. Only members who have finished the set can comment.
 * @param event The API Gateway proxy event.
 * @returns The new comment.
 */
export const createHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const { text, ...set } = parseBody(event, createDailyMixCommentSchema);
        const [user, entry] = await Promise.all([
            getUser(username),
            get<StoredEntry>(entryKey(username, set)),
        ]);
        if ((entry?.answers.length ?? 0) < DAILY_MIX_SIZE) {
            throw new ApiError({
                statusCode: 403,
                publicMessage: 'Finish the set before you comment on it',
            });
        }

        const comment: DailyMixComment = {
            id: randomUUID(),
            username,
            displayName: user.displayName || username,
            cohort: user.dojoCohort || '',
            text,
            createdAt: new Date().toISOString(),
            reactions: {},
        };
        await dynamo.send(
            new PutItemCommand({
                TableName: dailyMixTable,
                Item: { ...commentKey(set, comment.id), ...marshall(comment) },
            }),
        );
        return success(comment);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * Handles PUT /dojo-drills/daily-mix/comments/reactions. Saves the member's upvote and reactions
 * to a comment. Members cannot upvote their own.
 * @param event The API Gateway proxy event.
 * @returns The updated comment.
 */
export const reactHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const { id, upvoted, types, ...set } = parseBody(event, reactToDailyMixCommentSchema);
        const user = await getUser(username);
        const reaction: DailyMixReaction = {
            displayName: user.displayName || username,
            upvoted,
            types: [...new Set(types)],
        };
        const output = await dynamo.send(
            new UpdateItemCommand({
                TableName: dailyMixTable,
                Key: commentKey(set, id),
                UpdateExpression: 'SET reactions.#me = :reaction',
                ConditionExpression: upvoted
                    ? 'attribute_exists(pk) AND username <> :me'
                    : 'attribute_exists(pk)',
                ExpressionAttributeNames: { '#me': username },
                ExpressionAttributeValues: marshall({
                    ':reaction': reaction,
                    ...(upvoted && { ':me': username }),
                }),
                ReturnValues: 'ALL_NEW',
            }),
        );
        return success(toComment(unmarshall(output.Attributes ?? {}) as DailyMixComment));
    } catch (err) {
        return errToApiGatewayProxyResultV2(notFound(err));
    }
};

/**
 * Handles DELETE /dojo-drills/daily-mix/comments/{date}/{level}/{id}. Members can delete their
 * own comments, and admins all of them.
 * @param event The API Gateway proxy event.
 */
export const deleteHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const { id, ...set } = parsePathParameters(event, deleteDailyMixCommentSchema);
        const { isAdmin } = await getUser(username);
        await dynamo.send(
            new DeleteItemCommand({
                TableName: dailyMixTable,
                Key: commentKey(set, id),
                ...(!isAdmin && {
                    ConditionExpression: 'username = :me',
                    ExpressionAttributeValues: { ':me': { S: username } },
                }),
            }),
        );
        return success({ id });
    } catch (err) {
        return errToApiGatewayProxyResultV2(notFound(err));
    }
};

/** Turns a failed condition into a 404 error. */
function notFound(err: unknown) {
    return err instanceof ConditionalCheckFailedException
        ? new ApiError({ statusCode: 404, publicMessage: 'Comment not found' })
        : err;
}
