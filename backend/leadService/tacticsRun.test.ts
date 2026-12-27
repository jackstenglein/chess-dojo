import { unmarshall } from '@aws-sdk/util-dynamodb';
import { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handler, TACTICS_RUN_HASH } from './tacticsRun';

const mocks = vi.hoisted(() => ({ dynamoSend: vi.fn() }));

vi.mock('../directoryService/database', () => ({ dynamo: { send: mocks.dynamoSend } }));

async function save(body: object): Promise<APIGatewayProxyStructuredResultV2> {
    const event = { body: JSON.stringify(body) } as APIGatewayProxyEventV2;
    return (await handler(
        event,
        {} as never,
        () => undefined,
    )) as APIGatewayProxyStructuredResultV2;
}

const answer = (solved: boolean, rating: number) => ({
    area: 'openings',
    puzzleId: `p${rating}`,
    rating,
    solverMoves: 2,
    solved,
    seconds: 12.4,
    referenceSeconds: 20,
});

const run = {
    visitorId: 'visitor-1234abcd',
    runId: 'mabc123-run-5678',
    test: 'openings',
    rating: 1430,
    sd: 210,
    answers: [answer(true, 1000), answer(false, 1300), answer(true, 1200)],
    attribution: { utm_source: 'youtube' },
};

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.dynamoSend.mockReset().mockResolvedValue({});
});

describe('save tactics run', () => {
    it('stores the run under its id, with every answer and the solved count', async () => {
        const result = await save(run);
        expect(result.statusCode).toBe(200);
        const input = (mocks.dynamoSend.mock.calls[0][0] as { input: { Item: never } }).input;
        const item = unmarshall(input.Item);
        expect(item).toMatchObject({
            hash: TACTICS_RUN_HASH,
            range: run.runId,
            visitorId: run.visitorId,
            test: 'openings',
            rating: 1430,
            solved: 2,
            total: 3,
            attribution: run.attribution,
        });
        expect(item.answers).toEqual(run.answers);
        expect(typeof item.createdAt).toBe('string');
    });

    it('turns away a run with no answers, a bad id or an unknown test', async () => {
        for (const body of [
            { ...run, answers: [] },
            { ...run, visitorId: 'bad id with spaces' },
            { ...run, test: 'blitz' },
        ]) {
            expect((await save(body)).statusCode).toBe(400);
        }
        expect(mocks.dynamoSend).not.toHaveBeenCalled();
    });
});

describe('export tactics runs', () => {
    it('lists runs newest first, with the email of a visitor who gave one', async () => {
        const { runRows, toCsv } = await import('./exportTacticsRuns');
        const saved = (createdAt: string, visitorId: string) => ({
            ...run,
            test: 'openings' as const,
            visitorId,
            createdAt,
            solved: 2,
            total: 3,
        });
        const rows = runRows(
            [
                saved('2026-12-18T10:00:00Z', 'visitor-aaaaaaaa'),
                saved('2026-12-18T11:00:00Z', 'visitor-bbbbbbbb'),
            ],
            new Map([['visitor-aaaaaaaa', 'a@example.com']]),
        );
        expect(rows.runs.map((row) => row[3])).toEqual(['', 'a@example.com']);
        expect(rows.answers).toHaveLength(6);
        expect(toCsv(['x'], [['a,b'], ['say "hi"']])).toBe('x\n"a,b"\n"say ""hi"""\n');
    });
});
