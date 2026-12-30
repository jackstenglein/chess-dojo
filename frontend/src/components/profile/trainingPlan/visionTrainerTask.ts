import { CustomTask, ScoreboardDisplay } from '@/database/requirement';
import { dojoCohorts } from '@/database/user';

/** The Vision Trainer's task on each user's training plan (kept in user.customTasks). */
export const VISION_TRAINER_TASK_ID = 'dojo-vision-trainer';

/** The task's name on the training plan and in the activity feed. */
export const VISION_TRAINER_TASK_NAME = 'Vision Trainer';

/** The task's description on the training plan. */
export const VISION_TRAINER_TASK_DESCRIPTION =
    'Time spent in the Vision Trainer, logged automatically. Use Set goal to pick your own goal in minutes.';

/** The task as first added: Tactics, time only, no goal. */
export function visionTrainerTask(username: string): CustomTask {
    return {
        id: VISION_TRAINER_TASK_ID,
        owner: username,
        name: VISION_TRAINER_TASK_NAME,
        description: VISION_TRAINER_TASK_DESCRIPTION,
        counts: Object.fromEntries(dojoCohorts.map((c) => [c, 0])),
        scoreboardDisplay: ScoreboardDisplay.NonDojo,
        category: 'Tactics' as CustomTask['category'],
        numberOfCohorts: 1,
        progressBarSuffix: 'Minutes',
        updatedAt: new Date().toISOString(),
    };
}
