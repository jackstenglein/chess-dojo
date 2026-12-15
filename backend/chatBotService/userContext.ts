import { GetItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import { dynamo } from '../directoryService/database';
import { getActiveRequirements } from './knowledge';

const usersTable = `${process.env.stage}-users`;

interface UserRecord {
    username?: string;
    displayName?: string;
    dojoCohort?: string;
    ratingSystem?: string;
    subscriptionStatus?: string;
    subscriptionTier?: string;
    ratings?: Record<string, { currentRating?: number; startRating?: number }>;
    progress?: Record<
        string,
        {
            counts?: Record<string, number>;
            minutesSpent?: Record<string, number>;
        }
    >;
}

/**
 * Loads a compact read-only Training Plan snapshot for a signed-in member so
 * DojoAI can give personalized recommendations grounded in their progress.
 */
export async function loadUserContextSummary(username: string): Promise<string | undefined> {
    try {
        const [userOutput, requirements] = await Promise.all([
            dynamo.send(
                new GetItemCommand({
                    TableName: usersTable,
                    Key: marshall({ username }),
                }),
            ),
            getActiveRequirements(),
        ]);

        if (!userOutput.Item) {
            return undefined;
        }

        const user = unmarshall(userOutput.Item) as UserRecord;
        const cohort = user.dojoCohort;
        if (!cohort) {
            return undefined;
        }

        const preferredRating = user.ratingSystem ? user.ratings?.[user.ratingSystem] : undefined;
        const cohortRequirements = requirements.filter(
            (r) => r.counts && r.counts[cohort] !== undefined && r.counts[cohort] > 0,
        );

        const incompleteTasks: { name: string; category: string; progress: string }[] = [];
        let completedCount = 0;

        for (const req of cohortRequirements) {
            const target = req.counts?.[cohort] ?? 0;
            const prog = user.progress?.[req.id];
            const countKey =
                req.numberOfCohorts === 1 || req.numberOfCohorts === 0 ? 'ALL_COHORTS' : cohort;
            const current = prog?.counts?.[countKey] ?? 0;

            if (current >= target) {
                completedCount += 1;
            } else {
                incompleteTasks.push({
                    name: req.name,
                    category: req.category,
                    progress: `${current} / ${target}`,
                });
            }
        }

        const summary = {
            displayName: user.displayName || username,
            cohort,
            ratingSystem: user.ratingSystem,
            preferredRating: preferredRating
                ? {
                      current: preferredRating.currentRating,
                      start: preferredRating.startRating,
                  }
                : undefined,
            subscriptionTier: user.subscriptionTier || user.subscriptionStatus || 'FREE',
            cohortTasksCompleted: `${completedCount} / ${cohortRequirements.length}`,
            sampleIncompleteTasks: incompleteTasks.slice(0, 12),
        };

        return JSON.stringify(summary, null, 2);
    } catch (err) {
        console.warn('Failed to load personalized user context for DojoAI:', err);
        return undefined;
    }
}
