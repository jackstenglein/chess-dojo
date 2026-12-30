import {
    ConditionalCheckFailedException,
    DeleteItemCommand,
    GetItemCommand,
    PutItemCommand,
    QueryCommand,
} from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import { DailyMixSet } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { APIGatewayProxyEventV2 } from 'aws-lambda';
import { beforeEach, expect, it, vi } from 'vitest';
import { drawSets, StoredEntry } from './dailyMixCore';

const { send } = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock('../directoryService/database', () => ({ dynamo: { send }, getUser: vi.fn() }));

import { getUser } from '../directoryService/database';
import { answerHandler, checkHandler } from './dailyMix';
import { visitorUsername } from './dailyMixTable';

const ID = 'c0f5bf5c-7f0b-4b52-9d0e-6a5f3c1d2e4b';
const sets = drawSets(new Set());
const best = sets.easy.map((p) => ({ move: p.moves[0], ms: 20_000 }));
let saved: StoredEntry | undefined;

beforeEach(() => {
    saved = undefined;
    send.mockReset();
    send.mockImplementation((command: unknown) => {
        if (command instanceof GetItemCommand) {
            const isSets = command.input.Key?.pk.S === 'SETS';
            return { Item: isSets ? marshall({ sets }) : saved && marshall(saved) };
        }
        if (command instanceof QueryCommand) return { Items: [] };
        if (command instanceof PutItemCommand) {
            if (saved) {
                throw new ConditionalCheckFailedException({ message: '', $metadata: {} });
            }
            saved = unmarshall(command.input.Item ?? {}) as StoredEntry;
        }
        return {};
    });
});

async function check(answers: { move: string; ms: number }[], visitor?: object) {
    const body = JSON.stringify({ date: '2026-12-28', level: 'easy', answers, visitor });
    const result = (await checkHandler(
        { body, isBase64Encoded: false } as APIGatewayProxyEventV2,
        {} as never,
        () => undefined,
    )) as { statusCode: number; body: string };
    expect(result.statusCode).toBe(200);
    return JSON.parse(result.body) as DailyMixSet;
}

it('lists a visitor who finishes a set', async () => {
    const set = await check(best, { id: ID, name: ' Bobby  F ' });
    expect(saved).toMatchObject({
        displayName: 'Bobby F',
        visitor: true,
        setKey: '2026-12-28#easy',
    });
    expect(set.review?.results).toHaveLength(1);
    expect(set.review?.results[0]).toMatchObject({ displayName: 'Bobby F', correct: 8 });
    expect(set.review?.visitor).toBe(saved?.username);
    expect(JSON.stringify(set)).not.toContain(ID);
});

it('saves nothing before the set is finished', async () => {
    await check(best.slice(0, 7), { id: ID, name: 'Bobby' });
    expect(saved).toBeUndefined();
});

it.each([undefined, { id: ID, name: 'sh1t' }, { id: 'me', name: 'Bobby' }])(
    'lets visitors play without being listed: %j',
    async (visitor) => {
        const set = await check(best, visitor);
        expect(saved).toBeUndefined();
        expect(set.review?.results).toEqual([]);
    },
);

it('keeps the first result', async () => {
    const wrong = best.map((a, i) => (i ? a : { ...a, ms: 60_000 }));
    await check(wrong, { id: ID, name: 'Bobby' });
    const set = await check(best, { id: ID, name: 'Robert' });
    expect(set.review?.results[0]).toMatchObject({ displayName: 'Bobby', ms: 200_000 });
    expect(send.mock.calls.some(([c]) => c instanceof DeleteItemCommand)).toBe(false);
});

it('makes way for the member once the visitor has signed in', async () => {
    vi.mocked(getUser).mockResolvedValue({ username: 'bob' } as never);
    const body = { date: '2026-12-28', level: 'easy', index: 0, ...best[0], visitorId: ID };
    const event = {
        body: JSON.stringify(body),
        isBase64Encoded: false,
        requestContext: { authorizer: { jwt: { claims: { 'cognito:username': 'bob' } } } },
    } as unknown as Parameters<typeof answerHandler>[0];
    const result = await answerHandler(event, {} as never, () => undefined);
    expect(result).toMatchObject({ statusCode: 200 });
    const removed = send.mock.calls.flatMap(([c]) => (c instanceof DeleteItemCommand ? c : []));
    expect(removed.map((c) => c.input.Key)).toEqual([
        { pk: { S: `USER#${visitorUsername(ID)}` }, sk: { S: '2026-12-28#easy' } },
    ]);
});
