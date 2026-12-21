import * as z from 'zod';

/** The training plan opening tasks that have a suggested repertoire. */
export const OpeningSuggestionTask = z.enum(['white', 'e4', 'd4', 'nf3', 'c4']);

/** The training plan opening tasks that have a suggested repertoire. */
export type OpeningSuggestionTask = z.infer<typeof OpeningSuggestionTask>;

/**
 * Stored on a repertoire created from a suggestion. `task` is stable across cohorts; the
 * requirement id is the one that applied to the owner's cohort when it was created, since
 * the training plan has a different requirement per cohort tier.
 */
export const OpeningTrainingPlanLinkSchema = z.object({
    task: OpeningSuggestionTask,
    requirementId: z.string().min(1),
});

/** Links a repertoire to the training plan task it was suggested for. */
export type OpeningTrainingPlanLink = z.infer<typeof OpeningTrainingPlanLinkSchema>;

/** A suggested repertoire for one training plan opening task. */
export interface OpeningSuggestion {
    task: OpeningSuggestionTask;
    /** The name the generated repertoire gets. */
    name: string;
    color: 'white' | 'black';
    /** PGN the generated repertoire starts with. */
    pgn: string;
    /** First move of the PGN, if any (white's first move for the response repertoires). */
    firstMove?: string;
    /**
     * Name of the training plan requirement (without the leading "Build a "). Nf3 and c4
     * share one requirement.
     */
    requirementName: string;
}

export const OPENING_SUGGESTIONS: readonly OpeningSuggestion[] = [
    {
        task: 'white',
        name: 'White Repertoire',
        color: 'white',
        pgn: '',
        requirementName: 'White Repertoire',
    },
    {
        task: 'e4',
        name: 'Response to 1. e4',
        color: 'black',
        pgn: '1. e4 *',
        firstMove: 'e4',
        requirementName: 'Response to 1. e4',
    },
    {
        task: 'd4',
        name: 'Response to 1. d4',
        color: 'black',
        pgn: '1. d4 *',
        firstMove: 'd4',
        requirementName: 'Response to 1. d4',
    },
    {
        task: 'nf3',
        name: 'Response to 1. Nf3',
        color: 'black',
        pgn: '1. Nf3 *',
        firstMove: 'Nf3',
        requirementName: 'Response to 1. Nf3/c4',
    },
    {
        task: 'c4',
        name: 'Response to 1. c4',
        color: 'black',
        pgn: '1. c4 *',
        firstMove: 'c4',
        requirementName: 'Response to 1. Nf3/c4',
    },
];

/** Returns the suggestion for a task. */
export function getOpeningSuggestion(task: OpeningSuggestionTask): OpeningSuggestion {
    const suggestion = OPENING_SUGGESTIONS.find((s) => s.task === task);
    if (!suggestion) {
        throw new Error(`Unknown opening suggestion task: ${task}`);
    }
    return suggestion;
}

/** The fields of a training plan requirement needed to match it to a suggestion. */
export interface SuggestionRequirement {
    id: string;
    name: string;
    category?: string;
    counts?: Record<string, unknown>;
}

function normalizeRequirementName(name: string): string {
    return name
        .toLowerCase()
        .replace(/\s+/g, '')
        .replace(/^builda(n)?/, '');
}

/**
 * Finds the training plan requirement for a suggestion that applies to the cohort. The
 * requirements are matched by their names, since the plan has a different requirement
 * (with a different id) for each cohort tier. Returns undefined if the cohort's plan has no
 * such task (for example, there is no White Repertoire task below 1300).
 */
export function resolveSuggestionRequirement<T extends SuggestionRequirement>(
    task: OpeningSuggestionTask,
    cohort: string,
    requirements: readonly T[],
): T | undefined {
    const wanted = normalizeRequirementName(getOpeningSuggestion(task).requirementName);
    return requirements.find(
        (r) =>
            (r.category === undefined || r.category === 'Opening') &&
            r.counts?.[cohort] !== undefined &&
            normalizeRequirementName(r.name) === wanted,
    );
}

/**
 * Time between inputs after which the user counts as idle, in seconds. Editing a repertoire
 * involves long pauses to think about a position, so this is generous.
 */
export const EDIT_TIME_IDLE_CUTOFF_SECONDS = 3 * 60;

/** Minutes of editing that accumulate before they are logged to the training plan. */
export const EDIT_TIME_FLUSH_MINUTES = 5;
