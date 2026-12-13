import { ScanCommand, ScanCommandInput } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { dojoCohorts } from '@jackstenglein/chess-dojo-common/src/database/cohort';
import {
    GetTacticsForgerCohortRatingsResponse,
    TacticsForgerCohortRatings,
    TacticsForgerLeaderboardRow,
} from '@jackstenglein/chess-dojo-common/src/tacticsTrainer/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { errToApiGatewayProxyResultV2 } from '../directoryService/api';
import { dynamo } from '../directoryService/database';
import { tacticsForgerLeaderboardTable } from './progress';

/**
 * A median from fewer players than this is not shown: it says too little, and it
 * comes too close to one person's rating.
 */
export const MIN_COHORT_PLAYERS = 5;

/** How long a warm Lambda reuses the last result before scanning again. */
const CACHE_MS = 60 * 60 * 1000;

type Tab = 'tactics' | 'openings' | 'endgames';
const TABS: Tab[] = ['tactics', 'openings', 'endgames'];

type RatedRow = Pick<TacticsForgerLeaderboardRow, 'cohort' | 'tracks'>;

function median(values: number[]): number | null {
    if (values.length < MIN_COHORT_PLAYERS) {
        return null;
    }
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    const value = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
    return Math.round(value);
}

/**
 * Groups leaderboard rows by Dojo cohort and returns the median rating of each tab,
 * in cohort order. Rows without a cohort or without any rated tab are skipped.
 */
export function cohortRatings(rows: RatedRow[]): TacticsForgerCohortRatings[] {
    const byCohort = new Map<string, Record<Tab, number[]> & { players: number }>();
    for (const row of rows) {
        if (!row.cohort || !row.tracks) {
            continue;
        }
        const ratings = TABS.map((tab) => row.tracks[tab]?.rating ?? null);
        if (ratings.every((rating) => rating === null)) {
            continue;
        }
        const group = byCohort.get(row.cohort) ?? {
            players: 0,
            tactics: [],
            openings: [],
            endgames: [],
        };
        group.players++;
        TABS.forEach((tab, index) => {
            const rating = ratings[index];
            if (typeof rating === 'number' && Number.isFinite(rating)) {
                group[tab].push(rating);
            }
        });
        byCohort.set(row.cohort, group);
    }

    return dojoCohorts
        .filter((cohort) => (byCohort.get(cohort)?.players ?? 0) >= MIN_COHORT_PLAYERS)
        .map((cohort) => {
            const group = byCohort.get(cohort)!;
            return {
                cohort,
                players: group.players,
                median: {
                    tactics: median(group.tactics),
                    openings: median(group.openings),
                    endgames: median(group.endgames),
                },
            };
        });
}

let cache: { at: number; response: GetTacticsForgerCohortRatingsResponse } | undefined;

/**
 * Handles GET /public/tactics-trainer/cohort-ratings. Needs no login: the /tactics
 * landing page shows visitors how their test result compares with Dojoers.
 */
export const getHandler: APIGatewayProxyHandlerV2 = async () => {
    try {
        if (!cache || Date.now() - cache.at > CACHE_MS) {
            const rows: RatedRow[] = [];
            let startKey: ScanCommandInput['ExclusiveStartKey'];
            do {
                const output = await dynamo.send(
                    new ScanCommand({
                        TableName: tacticsForgerLeaderboardTable,
                        ProjectionExpression: 'cohort, tracks',
                        ExclusiveStartKey: startKey,
                    }),
                );
                for (const item of output.Items ?? []) {
                    rows.push(unmarshall(item) as RatedRow);
                }
                startKey = output.LastEvaluatedKey;
            } while (startKey);
            cache = { at: Date.now(), response: { cohorts: cohortRatings(rows) } };
        }
        return {
            statusCode: 200,
            headers: { 'Cache-Control': 'public, max-age=3600' },
            body: JSON.stringify(cache.response),
        };
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
