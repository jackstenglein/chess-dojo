import { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2, Context } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { send } = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock('../directoryService/database', () => ({ dynamo: { send } }));

import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { getHandler, saveHandler } from './progress';

type Command = { input: Record<string, never> };

const call = async (handler: typeof getHandler, body?: unknown, username = 'ann') => {
    const event = {
        requestContext: { authorizer: { jwt: { claims: { 'cognito:username': username } } } },
        body: body === undefined ? undefined : JSON.stringify(body),
        headers: {},
    } as unknown as APIGatewayProxyEventV2;
    const result = (await handler(
        event,
        {} as Context,
        () => undefined,
    )) as APIGatewayProxyStructuredResultV2;
    return { status: result.statusCode, body: JSON.parse(result.body ?? '{}') as unknown };
};

describe('drills progress', () => {
    beforeEach(() => send.mockReset());

    it('gives back what was saved', async () => {
        const data = { level: { lv: 3, b: 7 }, sessions: [{ at: 1, r: [['e4', 1]] }] };
        send.mockResolvedValueOnce({});
        expect(await call(saveHandler, { part: 'square-color', data, baseVersion: 0 })).toEqual({
            status: 200,
            body: { version: 1 },
        });
        const { input } = send.mock.calls[0][0] as Command;
        expect(input).toMatchObject({
            Item: { username: { S: 'ann' }, part: { S: 'square-color' }, version: { N: '1' } },
            ConditionExpression: 'attribute_not_exists(username)',
        });
        send.mockResolvedValueOnce({ Items: [(input as { Item: unknown }).Item] });
        expect(await call(getHandler)).toEqual({
            status: 200,
            body: { parts: { 'square-color': { data, version: 1 } } },
        });
        expect((send.mock.calls[1][0] as Command).input).toMatchObject({
            ExpressionAttributeValues: { ':username': { S: 'ann' } },
        });
    });

    it('returns nothing for a member who has not saved', async () => {
        send.mockResolvedValueOnce({ Items: [] });
        expect(await call(getHandler)).toEqual({ status: 200, body: { parts: {} } });
    });

    it('turns down a save that is not based on the latest one', async () => {
        send.mockRejectedValueOnce(
            new ConditionalCheckFailedException({ message: 'no', $metadata: {} }),
        );
        const { status } = await call(saveHandler, {
            part: 'follow-game',
            data: {},
            baseVersion: 4,
        });
        expect(status).toBe(409);
        expect((send.mock.calls[0][0] as Command).input).toMatchObject({
            ConditionExpression: 'version = :base',
            ExpressionAttributeValues: { ':base': { N: '4' } },
        });
    });

    it('turns down a part that does not exist and one that is too large', async () => {
        expect((await call(saveHandler, { part: 'x', data: {}, baseVersion: 0 })).status).toBe(400);
        const noise = Array.from({ length: 80_000 }, () => Math.random());
        expect(
            (await call(saveHandler, { part: 'follow-game', data: { noise }, baseVersion: 0 }))
                .status,
        ).toBe(413);
        expect(send).not.toHaveBeenCalled();
    });
});
