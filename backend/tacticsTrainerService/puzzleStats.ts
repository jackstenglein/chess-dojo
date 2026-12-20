/**
 * Reads every player's saved Tactics Forger progress and writes per-puzzle stats
 * for the tactics test on the /tactics landing page: for each puzzle, how many
 * players met it, how many solved it on their first try, and the median time of
 * those who solved it. It also fits how solve time grows with puzzle rating, for
 * puzzles too few players have met.
 *
 * Read-only: it scans the progress table and changes nothing. The output names no
 * player, only puzzle ids and counts.
 *
 * Usage, from the backend folder, with AWS credentials that can scan the table:
 *   stage=prod npx tsx tacticsTrainerService/puzzleStats.ts
 * Then, from the frontend folder, rebuild the test's pack so it picks the stats up:
 *   node scripts/build-tactics-assessment-pack.mjs
 */
/* eslint-disable no-console -- a command-line script reports its result on stdout */
import { DynamoDBClient, ScanCommand, ScanCommandInput } from '@aws-sdk/client-dynamodb';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fitTimeCurve, ForgerProgress, PuzzleStatsCollector } from './puzzleStatsCore';
import { unpackProgress } from './storage';

const stage = process.env.stage;
if (!stage) {
    console.error('ERROR: stage environment variable is required (e.g. stage=prod)');
    process.exit(1);
}

/** Puzzles fewer players met are left out of the file: one or two times say nothing. */
const MIN_ATTEMPTS = 8;

const OUTPUT = path.resolve(
    __dirname,
    '../../frontend/src/app/[locale]/tactics/assessment/puzzleStats.json',
);

async function main() {
    const dynamo = new DynamoDBClient({ region: 'us-east-1' });
    const collector = new PuzzleStatsCollector();
    let startKey: ScanCommandInput['ExclusiveStartKey'];
    let unreadable = 0;
    do {
        const output = await dynamo.send(
            new ScanCommand({
                TableName: `${stage}-tactics-trainer-progress`,
                ProjectionExpression: 'progress',
                ExclusiveStartKey: startKey,
            }),
        );
        for (const item of output.Items ?? []) {
            const packed = item.progress?.B;
            if (!packed) {
                continue;
            }
            try {
                collector.add(unpackProgress(packed) as ForgerProgress);
            } catch {
                unreadable++;
            }
        }
        startKey = output.LastEvaluatedKey;
        process.stdout.write(`\r${collector.players} players read`);
    } while (startKey);
    process.stdout.write('\n');

    const bands = collector.bands();
    const curve = fitTimeCurve(bands);
    const puzzles = collector.puzzles(MIN_ATTEMPTS);
    writeFileSync(
        OUTPUT,
        JSON.stringify({
            generatedAt: new Date().toISOString(),
            stage,
            players: collector.players,
            firstTries: collector.attempts,
            curve: curve ?? null,
            bands,
            puzzles,
        }) + '\n',
    );

    console.log(`${collector.players} players, ${collector.attempts} first tries`);
    console.log(`${Object.keys(puzzles).length} puzzles met by ${MIN_ATTEMPTS}+ players`);
    console.log(curve ? `Time curve: ${JSON.stringify(curve)}` : 'Too little data for a curve');
    if (unreadable) {
        console.log(`${unreadable} progress records could not be read`);
    }
    console.log(`Wrote ${OUTPUT}`);
}

void main();
