/**
 * Writes every saved run of the /tactics test to two CSV files:
 *   - tactics-runs.csv: one row per run, with the test, the rating shown, how many
 *     puzzles were solved and, when the visitor asked for the guide, their email;
 *   - tactics-answers.csv: one row per puzzle of every run, with its rating, whether
 *     it was solved and how long it took against its average.
 * A run is matched to an email through the visitor id that the page sends with both.
 *
 * Read-only: it queries the lead table and changes nothing. The files hold emails,
 * so keep them private.
 *
 * Usage, from the backend folder, with AWS credentials that can read the table:
 *   stage=prod npx tsx leadService/exportTacticsRuns.ts [output folder]
 */
/* eslint-disable no-console -- a command-line script reports its result on stdout */
import { DynamoDBClient, QueryCommand, QueryCommandInput } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { LeadType } from '@jackstenglein/chess-dojo-common/src/lead/api';
import { TacticsRun } from '@jackstenglein/chess-dojo-common/src/lead/tactics';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { TACTICS_RUN_HASH } from './tacticsRun';

/** Every item under one hash key of the lead table. */
async function queryAll(
    dynamo: DynamoDBClient,
    table: string,
    hash: string,
): Promise<Record<string, unknown>[]> {
    const items: Record<string, unknown>[] = [];
    let startKey: QueryCommandInput['ExclusiveStartKey'];
    do {
        const page = await dynamo.send(
            new QueryCommand({
                TableName: table,
                KeyConditionExpression: '#hash = :hash',
                ExpressionAttributeNames: { '#hash': 'hash' },
                ExpressionAttributeValues: { ':hash': { S: hash } },
                ExclusiveStartKey: startKey,
            }),
        );
        items.push(...(page.Items ?? []).map((item) => unmarshall(item)));
        startKey = page.LastEvaluatedKey;
    } while (startKey);
    return items;
}

/** A CSV cell: quoted when it holds a comma, quote or line break. */
export function csvCell(value: unknown): string {
    const text = value === undefined || value === null ? '' : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(header: string[], rows: unknown[][]): string {
    return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n') + '\n';
}

type SavedRun = TacticsRun & { createdAt: string; solved: number; total: number };

/** The CSV rows for the runs, newest first, with the email of each visitor who gave one. */
export function runRows(runs: SavedRun[], emails: Map<string, string>) {
    const sorted = [...runs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const runLines = sorted.map((run) => [
        run.createdAt,
        run.runId,
        run.visitorId,
        emails.get(run.visitorId) ?? '',
        run.test,
        run.rating,
        run.sd,
        run.areas?.themes ?? '',
        run.areas?.mates ?? '',
        run.solved,
        run.total,
        run.attribution?.utm_source ?? '',
    ]);
    const answers = sorted.flatMap((run) =>
        run.answers.map((answer, index) => [
            run.createdAt,
            run.runId,
            emails.get(run.visitorId) ?? '',
            run.test,
            index + 1,
            answer.area,
            answer.puzzleId,
            answer.rating,
            answer.solved ? 'yes' : 'no',
            answer.seconds,
            answer.referenceSeconds ?? '',
        ]),
    );
    return { runs: runLines, answers };
}

async function main() {
    const stage = process.env.stage;
    if (!stage) {
        console.error('ERROR: stage environment variable is required (e.g. stage=prod)');
        process.exit(1);
    }
    const table = `${stage}-leads`;
    const dynamo = new DynamoDBClient({ region: 'us-east-1' });
    const out = path.resolve(process.argv[2] ?? '.');
    const [runs, leads] = await Promise.all([
        queryAll(dynamo, table, TACTICS_RUN_HASH) as Promise<SavedRun[]>,
        queryAll(dynamo, table, LeadType.enum.TACTICS_ASSESSMENT),
    ]);
    const emails = new Map<string, string>();
    for (const lead of leads) {
        if (typeof lead.visitorId === 'string' && typeof lead.email === 'string') {
            emails.set(lead.visitorId, lead.email);
        }
    }
    const rows = runRows(runs, emails);
    writeFileSync(
        path.join(out, 'tactics-runs.csv'),
        toCsv(
            [
                'finished',
                'run',
                'visitor',
                'email',
                'test',
                'rating',
                'sd',
                'themes',
                'mates',
                'solved',
                'puzzles',
                'source',
            ],
            rows.runs,
        ),
    );
    writeFileSync(
        path.join(out, 'tactics-answers.csv'),
        toCsv(
            [
                'finished',
                'run',
                'email',
                'test',
                'puzzle',
                'area',
                'puzzle id',
                'puzzle rating',
                'solved',
                'seconds',
                'average seconds',
            ],
            rows.answers,
        ),
    );
    const withEmail = runs.filter((run) => emails.has(run.visitorId)).length;
    console.log(`${runs.length} runs (${withEmail} with an email), ${leads.length} guide requests`);
    console.log(`Wrote ${path.join(out, 'tactics-runs.csv')} and tactics-answers.csv`);
}

if (require.main === module) {
    main().catch((err: unknown) => {
        console.error(err);
        process.exit(1);
    });
}
