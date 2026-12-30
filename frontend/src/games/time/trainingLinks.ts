import { Chess } from '@jackstenglein/chess';

/** The PGN tag that keeps which tasks a game is logged to, once the user changes the default. */
export const TRAINING_LOG_TAG = 'TrainingLog';

/**
 * Games created before this are only logged as played if the user links them, so that opening an
 * old game does not log it.
 */
const AUTO_LOG_START = '2026-12-30';

/** The training plan tasks that a game in My Games is logged to. */
export interface TrainingLinks {
    classical: boolean;
    annotate: boolean;
}

/**
 * Returns the tasks that the game is logged to.
 * @param chess The game.
 * @param createdAt When the game was created on the site, in ISO format.
 */
export function getTrainingLinks(chess: Chess, createdAt: string): TrainingLinks {
    const tag = chess.header().getRawValue(TRAINING_LOG_TAG);
    if (!tag) {
        return { classical: createdAt >= AUTO_LOG_START, annotate: true };
    }
    const tasks = tag.split(',');
    return { classical: tasks.includes('classical'), annotate: tasks.includes('annotate') };
}

/** Returns the value of the tag for the given tasks. */
export function formatTrainingLinks(links: TrainingLinks): string {
    const tasks = [links.classical && 'classical', links.annotate && 'annotate'].filter(Boolean);
    return tasks.join(',') || 'none';
}
