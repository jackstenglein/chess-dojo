import { ScanCommand } from '@aws-sdk/client-dynamodb';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { dynamo } from '../directoryService/database';

const s3 = new S3Client({ region: 'us-east-1' });
const requirementsTable = `${process.env.stage}-requirements`;
const knowledgeBucket = process.env.knowledgeBucket;
const KNOWLEDGE_KEY = 'dojo-docs.md';
const CACHE_TTL_MS = 15 * 60 * 1000;

export interface RequirementSummary {
    id: string;
    name: string;
    category: string;
    counts?: Record<string, number>;
    numberOfCohorts?: number;
    status?: string;
}

const FALLBACK_DOJO_DOCS = `# ChessDojo Core Knowledge

## Philosophy & Training Approach
- ChessDojo is a structured, self-paced chess improvement program led by GM Jesse Kraai, IM Kostya Kavutskiy, and IM David Pruess.
- Core training principles:
  - Play classical games at your cohort's minimum time control (<800: 30+0, 800-1200: 45+15, 1200-1600: 60+30, 1600-2000: 90+30, 2000+: 90+30) and annotate them yourself before turning on an engine.
  - Use the +/-/= sparring and opponent method (play stronger, weaker, and equal opponents).
  - Emphasize "sweat work" (deep calculation, endgame sparring, classical game analysis) at least 3x/week over mindless blitz or puzzle guessing.
  - You do not need to finish 100% of every task in a cohort to graduate; focus on consistent progress and raising your rating.

## Key Site Routes (always link using markdown paths)
- Training Plan & Progress: /profile?view=progress
- Dojo Rush (10 min, 3 strikes): /puzzles/rush
- Tactics Forger: /tactics-forger
- Checkmate Puzzles & Tactics Tests: /tests
- Games & Analysis Board: /games/analysis, /games
- Calendar & Sparring Scheduling: /calendar
- Tournaments (Round Robin, Open Classical, DojoLiga): /tournaments
- Live Classes: /live-classes
- Books & Guides: /learn/books, /learn/guides, /learn/ratings, /learn/sparring
- Courses: /courses
- Scoreboard & Search Users: /scoreboard, /scoreboard/search
- Help, FAQs & Support Tickets: /help, /help#support-ticket
- Profile Settings & Billing/Cancellation: /profile/edit
`;

let cachedDocs: { content: string; fetchedAt: number } | undefined;
let cachedRequirements: { items: RequirementSummary[]; fetchedAt: number } | undefined;

/**
 * Loads the synced ChessDojo knowledge markdown from S3, with an in-memory cache
 * and a built-in core fallback if the S3 object has not been synced yet.
 */
export async function getDojoKnowledge(): Promise<string> {
    if (cachedDocs && Date.now() - cachedDocs.fetchedAt < CACHE_TTL_MS) {
        return cachedDocs.content;
    }

    if (knowledgeBucket) {
        try {
            const response = await s3.send(
                new GetObjectCommand({
                    Bucket: knowledgeBucket,
                    Key: KNOWLEDGE_KEY,
                }),
            );
            const body = await response.Body?.transformToString();
            if (body && body.trim().length > 0) {
                cachedDocs = { content: body, fetchedAt: Date.now() };
                return body;
            }
        } catch (err) {
            console.warn('Failed to load DojoAI knowledge from S3, using fallback:', err);
        }
    }

    cachedDocs = { content: FALLBACK_DOJO_DOCS, fetchedAt: Date.now() };
    return FALLBACK_DOJO_DOCS;
}

/**
 * Loads active Training Plan requirements from DynamoDB with a 15-minute cache.
 */
export async function getActiveRequirements(): Promise<RequirementSummary[]> {
    if (cachedRequirements && Date.now() - cachedRequirements.fetchedAt < CACHE_TTL_MS) {
        return cachedRequirements.items;
    }

    try {
        const items: RequirementSummary[] = [];
        let lastEvaluatedKey: Record<string, unknown> | undefined;

        do {
            const output = await dynamo.send(
                new ScanCommand({
                    TableName: requirementsTable,
                    ProjectionExpression: 'id, #n, category, counts, numberOfCohorts, #s',
                    ExpressionAttributeNames: {
                        '#n': 'name',
                        '#s': 'status',
                    },
                    ExclusiveStartKey: lastEvaluatedKey as never,
                }),
            );
            for (const raw of output.Items ?? []) {
                const req = unmarshall(raw) as RequirementSummary;
                if (req.status === 'ACTIVE') {
                    items.push(req);
                }
            }
            lastEvaluatedKey = output.LastEvaluatedKey as Record<string, unknown> | undefined;
        } while (lastEvaluatedKey);

        cachedRequirements = { items, fetchedAt: Date.now() };
        return items;
    } catch (err) {
        console.warn('Failed to scan requirements for DojoAI context:', err);
        return cachedRequirements?.items ?? [];
    }
}
