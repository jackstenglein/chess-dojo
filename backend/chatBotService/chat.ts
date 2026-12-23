import { GetItemCommand, PutItemCommand, UpdateItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import {
    ChatRequestSchema,
    ChatResponse,
    Message,
} from '@jackstenglein/chess-dojo-common/src/chatBot/api';
import { APIGatewayProxyEventV2, APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { Filter } from 'bad-words';
import { v4 as uuidv4 } from 'uuid';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    getUserInfo,
    parseEvent,
    success,
} from '../directoryService/api';
import { dynamo } from '../directoryService/database';
import { generateDojoAiReply } from './gemini';
import { getDojoKnowledge } from './knowledge';
import { loadUserContextSummary } from './userContext';

const threadsTable = process.env.threadsTable || `${process.env.stage}-dojoai-threads`;
const MAX_STORED_MESSAGES = 30;
const AUTH_DAILY_LIMIT = 50;
const ANON_DAILY_LIMIT = 15;
const AUTH_TTL_SECONDS = 90 * 24 * 60 * 60;
const ANON_TTL_SECONDS = 7 * 24 * 60 * 60;

/**
 * Handles POST /dojoai/chat (JWT-authenticated) and POST /public/dojoai/chat (anonymous).
 * Calls Google Gemini grounded in ChessDojo docs and optional member Training Plan context.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const userInfo = getUserInfo(event);
        const isAuthenticated = Boolean(userInfo.username);
        const request = parseEvent(event, ChatRequestSchema);

        const rateLimitOwner = isAuthenticated
            ? `user#${userInfo.username}`
            : `ip#${getClientIp(event)}`;
        await enforceDailyRateLimit(
            rateLimitOwner,
            isAuthenticated ? AUTH_DAILY_LIMIT : ANON_DAILY_LIMIT,
        );

        const threadId = request.threadId || (isAuthenticated ? 'default' : uuidv4());
        const ownerId = isAuthenticated ? `user#${userInfo.username}` : `anon#${threadId}`;

        const cleaned = cleanMessage(request.message);
        const [history, knowledge, userContext] = await Promise.all([
            loadThreadMessages(ownerId, threadId),
            getDojoKnowledge(),
            isAuthenticated
                ? loadUserContextSummary(userInfo.username)
                : Promise.resolve(undefined),
        ]);

        const replyText = await generateDojoAiReply({
            history,
            userMessage: cleaned,
            knowledge,
            userContext,
        });

        const now = new Date().toISOString();
        const userMsg: Message = {
            id: uuidv4(),
            role: 'user',
            content: cleaned,
            createdAt: now,
        };
        const assistantMsg: Message = {
            id: uuidv4(),
            role: 'assistant',
            content: replyText,
            createdAt: now,
        };

        const updatedMessages = [...history, userMsg, assistantMsg].slice(-MAX_STORED_MESSAGES);
        await saveThreadMessages(
            ownerId,
            threadId,
            updatedMessages,
            isAuthenticated ? AUTH_TTL_SECONDS : ANON_TTL_SECONDS,
        );

        const response: ChatResponse = {
            text: replyText,
            messageId: assistantMsg.id,
            threadId,
        };
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

function getClientIp(event: APIGatewayProxyEventV2): string {
    return event.requestContext?.http?.sourceIp || 'unknown';
}

async function enforceDailyRateLimit(ownerId: string, limit: number): Promise<void> {
    const today = new Date().toISOString().slice(0, 10);
    const ttl = Math.floor(Date.now() / 1000) + 48 * 60 * 60;

    const output = await dynamo.send(
        new UpdateItemCommand({
            TableName: threadsTable,
            Key: marshall({ ownerId, sk: `ratelimit#${today}` }),
            UpdateExpression: 'ADD #count :inc SET #ttl = if_not_exists(#ttl, :ttl)',
            ExpressionAttributeNames: {
                '#count': 'count',
                '#ttl': 'ttl',
            },
            ExpressionAttributeValues: marshall({
                ':inc': 1,
                ':ttl': ttl,
            }),
            ReturnValues: 'UPDATED_NEW',
        }),
    );

    const attrs = output.Attributes ? unmarshall(output.Attributes) : undefined;
    const count = typeof attrs?.count === 'number' ? attrs.count : 0;
    if (count > limit) {
        throw new ApiError({
            statusCode: 429,
            publicMessage: `You have reached the daily DojoAI message limit (${limit} messages/day). Please try again tomorrow.`,
        });
    }
}

async function loadThreadMessages(ownerId: string, threadId: string): Promise<Message[]> {
    const output = await dynamo.send(
        new GetItemCommand({
            TableName: threadsTable,
            Key: marshall({ ownerId, sk: `thread#${threadId}` }),
        }),
    );
    if (!output.Item) {
        return [];
    }
    const item = unmarshall(output.Item) as { messages?: Message[] };
    return item.messages ?? [];
}

async function saveThreadMessages(
    ownerId: string,
    threadId: string,
    messages: Message[],
    ttlSeconds: number,
): Promise<void> {
    const ttl = Math.floor(Date.now() / 1000) + ttlSeconds;
    await dynamo.send(
        new PutItemCommand({
            TableName: threadsTable,
            Item: marshall(
                {
                    ownerId,
                    sk: `thread#${threadId}`,
                    messages,
                    updatedAt: new Date().toISOString(),
                    ttl,
                },
                { removeUndefinedValues: true },
            ),
        }),
    );
}

function cleanMessage(message: string): string {
    const customFilter = new Filter({ placeHolder: '' });
    return customFilter.clean(message);
}
