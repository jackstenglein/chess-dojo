import { BatchWriteItemCommand } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2, Context } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { send, getUser } = vi.hoisted(() => ({ send: vi.fn(), getUser: vi.fn() }));
vi.mock('../directoryService/database', () => ({ dynamo: { send }, getUser }));

import { ApiError } from '../directoryService/api';
import { handler } from './events';

/** Sends events as a signed-in member and returns the answer with the rows that were written. */
async function record(events: object[]) {
    const request = {
        body: JSON.stringify({ events }),
        requestContext: { authorizer: { jwt: { claims: { 'cognito:username': 'member' } } } },
    } as unknown as APIGatewayProxyEventV2;
    const response = (await handler(
        request,
        {} as Context,
        () => undefined,
    )) as APIGatewayProxyStructuredResultV2;
    const rows = send.mock.calls.flatMap(([command]) =>
        Object.values((command as BatchWriteItemCommand).input.RequestItems ?? {})
            .flat()
            .map((r) => unmarshall(r.PutRequest?.Item ?? {})),
    );
    return { response, rows };
}

const event = (o: object) => ({ id: crypto.randomUUID(), at: new Date().toISOString(), ...o });

describe('recording events', () => {
    beforeEach(() => {
        send.mockReset().mockResolvedValue({});
        getUser.mockReset().mockResolvedValue({ dojoCohort: '1200-1300' });
    });

    it.each([
        { run: 'colors', seconds: 60, score: 21, coords: false },
        { run: 'vision', seconds: 60, score: 5, coords: true },
        { run: 'mates', seconds: 180, score: 7, coords: false },
    ])('saves a signed-in run of $run with everything the averages need', async (run) => {
        const { response, rows } = await record([event({ type: 'run', timed: true, ...run })]);
        expect(response.statusCode).toBe(200);
        expect(getUser).toHaveBeenCalledWith('member');
        expect(rows).toEqual([
            expect.objectContaining({
                ...run,
                type: 'run',
                timed: true,
                username: 'member',
                cohort: '1200-1300',
            }),
        ]);
    });

    it.each([
        { drill: 'puzzles', puzzleId: 'q3GfC', hard: true, coords: false },
        { drill: 'resource', puzzleId: 'q3GfC', coords: true },
        { drill: 'frozen', puzzleId: 'yqurd', moves: 2, coords: true },
        { drill: 'games', puzzleId: 'Tal|Botvinnik|1960|18', moves: 10, coords: true },
    ])('saves a signed-in puzzle of $drill with the cohort', async (puzzle) => {
        const { rows } = await record([event({ type: 'puzzle', result: 'solved', ...puzzle })]);
        expect(rows).toEqual([expect.objectContaining({ ...puzzle, cohort: '1200-1300' })]);
    });

    it('still saves a member without a profile, and saves nothing if the lookup fails', async () => {
        const run = event({ type: 'run', run: 'colors' });
        getUser.mockRejectedValue(new ApiError({ statusCode: 404, publicMessage: 'not found' }));
        const { response, rows } = await record([run]);
        expect(response.statusCode).toBe(200);
        expect(rows).toHaveLength(1);
        expect(rows[0]).not.toHaveProperty('cohort');

        send.mockClear();
        getUser.mockRejectedValue(new Error('down'));
        expect((await record([run])).response.statusCode).toBe(500);
        expect(send).not.toHaveBeenCalled();
    });

    it('does not look the member up without a result', async () => {
        const { rows } = await record([event({ type: 'open' })]);
        expect(rows).toHaveLength(1);
        expect(getUser).not.toHaveBeenCalled();
    });
});
