import { PutItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import { ChatFeedbackRequestSchema } from '@jackstenglein/chess-dojo-common/src/chatBot/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    errToApiGatewayProxyResultV2,
    getUserInfo,
    parseEvent,
    success,
} from '../directoryService/api';
import { dynamo } from '../directoryService/database';

const threadsTable = process.env.threadsTable || `${process.env.stage}-dojoai-threads`;

/**
 * Handles POST /dojoai/feedback and POST /public/dojoai/feedback.
 * Stores thumbs-up / thumbs-down feedback on DojoAI replies for quality review.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const userInfo = getUserInfo(event);
        const request = parseEvent(event, ChatFeedbackRequestSchema);
        const ownerId = userInfo.username
            ? `user#${userInfo.username}`
            : `anon#${request.threadId}`;

        await dynamo.send(
            new PutItemCommand({
                TableName: threadsTable,
                Item: marshall(
                    {
                        ownerId,
                        sk: `feedback#${request.messageId}`,
                        threadId: request.threadId,
                        messageId: request.messageId,
                        rating: request.rating,
                        comment: request.comment,
                        createdAt: new Date().toISOString(),
                    },
                    { removeUndefinedValues: true },
                ),
            }),
        );

        return success({ ok: true });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
