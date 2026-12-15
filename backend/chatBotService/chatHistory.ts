import { GetItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import {
    GetChatHistoryRequestSchema,
    GetChatHistoryResponse,
    Message,
} from '@jackstenglein/chess-dojo-common/src/chatBot/api';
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
 * Handles GET /dojoai/chat (JWT-authenticated) and GET /public/dojoai/chat (anonymous).
 * Authenticated users can only read their own threads; public calls can only read anon threads.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const userInfo = getUserInfo(event);
        const request = parseEvent(event, GetChatHistoryRequestSchema);
        const isAuthenticated = Boolean(userInfo.username);

        if (!isAuthenticated && !request.threadId) {
            return success({ messages: [] });
        }

        const threadId = request.threadId || 'default';
        const ownerId = isAuthenticated ? `user#${userInfo.username}` : `anon#${threadId}`;

        const output = await dynamo.send(
            new GetItemCommand({
                TableName: threadsTable,
                Key: marshall({ ownerId, sk: `thread#${threadId}` }),
            }),
        );

        let messages: Message[] = [];
        if (output.Item) {
            const item = unmarshall(output.Item) as { messages?: Message[] };
            messages = item.messages ?? [];
        }

        const response: GetChatHistoryResponse = { messages };
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
