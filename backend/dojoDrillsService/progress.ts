import {
    AttributeValue,
    ConditionalCheckFailedException,
    PutItemCommand,
    QueryCommand,
} from '@aws-sdk/client-dynamodb';
import {
    DOJO_DRILLS_PROGRESS_PARTS,
    DojoDrillsProgressPart,
    GetDojoDrillsProgressResponse,
    SaveDojoDrillsProgressResponse,
    saveDojoDrillsProgressSchema,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/progress';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { gunzipSync, gzipSync } from 'zlib';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseBody,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { dynamo } from '../directoryService/database';

/** A row per member and part of their progress. The saved values are gzipped JSON. */
export const dojoDrillsProgressTable = `${process.env.stage}-dojo-drills-progress`;

/** The most a gzipped part can take: DynamoDB items are capped at 400 KB. */
const MAX_PACKED_BYTES = 350_000;

/**
 * Handles GET /dojo-drills/progress. Loads the calling member's progress in the drills.
 * @param event The API Gateway proxy event.
 * @returns The parts the member has saved.
 */
export const getHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const response: GetDojoDrillsProgressResponse = { parts: {} };
        let startKey: Record<string, AttributeValue> | undefined;
        do {
            const output = await dynamo.send(
                new QueryCommand({
                    TableName: dojoDrillsProgressTable,
                    KeyConditionExpression: 'username = :username',
                    ExpressionAttributeValues: { ':username': { S: username } },
                    ConsistentRead: true,
                    ExclusiveStartKey: startKey,
                }),
            );
            for (const item of output.Items ?? []) {
                const part = item.part?.S as DojoDrillsProgressPart;
                if (!DOJO_DRILLS_PROGRESS_PARTS.includes(part) || !item.data?.B) continue;
                response.parts[part] = {
                    data: JSON.parse(gunzipSync(item.data.B).toString('utf8')) as Record<
                        string,
                        unknown
                    >,
                    version: Number(item.version?.N),
                };
            }
            startKey = output.LastEvaluatedKey;
        } while (startKey);
        // Not success(): it would write everyone's whole progress to the log.
        return { statusCode: 200, body: JSON.stringify(response) };
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * Handles PUT /dojo-drills/progress. Saves one part of the calling member's progress, if it is
 * based on the latest saved version. Fails with 409 otherwise.
 * @param event The API Gateway proxy event.
 * @returns The new version of the part.
 */
export const saveHandler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const { part, data, baseVersion } = parseBody(event, saveDojoDrillsProgressSchema);

        const packed = gzipSync(JSON.stringify(data));
        if (packed.length > MAX_PACKED_BYTES) {
            throw new ApiError({
                statusCode: 413,
                publicMessage: 'Drills progress is too large to save',
                privateMessage: `${part} of ${username} is ${packed.length} bytes gzipped`,
            });
        }

        const version = baseVersion + 1;
        try {
            await dynamo.send(
                new PutItemCommand({
                    TableName: dojoDrillsProgressTable,
                    Item: {
                        username: { S: username },
                        part: { S: part },
                        data: { B: packed },
                        version: { N: `${version}` },
                        updatedAt: { S: new Date().toISOString() },
                    },
                    ...(baseVersion === 0
                        ? { ConditionExpression: 'attribute_not_exists(username)' }
                        : {
                              ConditionExpression: 'version = :base',
                              ExpressionAttributeValues: { ':base': { N: `${baseVersion}` } },
                          }),
                }),
            );
        } catch (err) {
            if (err instanceof ConditionalCheckFailedException) {
                throw new ApiError({
                    statusCode: 409,
                    publicMessage: 'Progress was saved from another device',
                });
            }
            throw err;
        }
        const response: SaveDojoDrillsProgressResponse = { version };
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
