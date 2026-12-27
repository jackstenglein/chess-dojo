import { resolveSuggestionRequirement, type OpeningSuggestionTask } from '@/database/openings';
import { ScoreboardDisplay, type Requirement } from '@/database/requirement';

/** A repertoire that was drilled in a session, as far as training plan credit is concerned. */
export interface DrilledRepertoire {
    owner: string;
    name: string;
    trainingPlan?: { task: OpeningSuggestionTask };
}

/** One training plan requirement that a drill session should be logged to. */
export interface DrillCredit {
    requirement: Requirement;
    repertoireName: string;
    minutes: number;
    cards: number;
}

/**
 * Splits whole minutes between groups in proportion to their card counts, using the largest
 * remainder method so the shares always add up to `minutes`. Ties go to the group with more
 * cards, then to the earlier group.
 */
export function splitMinutesByCards(minutes: number, cardCounts: number[]): number[] {
    const total = cardCounts.reduce((sum, n) => sum + n, 0);
    if (total === 0) {
        return cardCounts.map(() => 0);
    }

    const exact = cardCounts.map((n) => (minutes * n) / total);
    const shares = exact.map(Math.floor);
    let leftover = minutes - shares.reduce((sum, n) => sum + n, 0);

    const byRemainder = exact
        .map((value, i) => ({ i, remainder: value - shares[i] }))
        .sort(
            (a, b) => b.remainder - a.remainder || cardCounts[b.i] - cardCounts[a.i] || a.i - b.i,
        );
    for (const { i } of byRemainder) {
        if (leftover <= 0) {
            break;
        }
        shares[i]++;
        leftover--;
    }
    return shares;
}

/**
 * Works out which training plan tasks a drill session earns credit for when it was not opened
 * from a specific task. Only repertoires the user owns that are linked to a training plan task
 * are credited, and the task is looked up in the user's current cohort.
 *
 * The session's whole minutes are split between every repertoire drilled in proportion to the
 * cards drilled in each, so time spent on unlinked repertoires is not credited. A task that
 * counts minutes needs at least one minute to log anything; other tasks are credited for
 * their cards even when their share rounds down to zero minutes.
 */
export function planDrillCredits({
    username,
    cohort,
    minutes,
    cardsByRepertoire,
    repertoires,
    requirements,
}: {
    username: string;
    cohort: string;
    minutes: number;
    /** Cards drilled, keyed by repertoire key. */
    cardsByRepertoire: Map<string, number>;
    repertoires: Map<string, DrilledRepertoire>;
    requirements: readonly Requirement[];
}): DrillCredit[] {
    const keys = [...cardsByRepertoire.keys()];
    const shares = splitMinutesByCards(
        minutes,
        keys.map((key) => cardsByRepertoire.get(key) ?? 0),
    );

    const credits = new Map<string, DrillCredit>();
    keys.forEach((key, i) => {
        const repertoire = repertoires.get(key);
        const task = repertoire?.trainingPlan?.task;
        if (!repertoire || !task || repertoire.owner !== username) {
            return;
        }
        const requirement = resolveSuggestionRequirement(task, cohort, requirements);
        if (!requirement) {
            return;
        }

        const cards = cardsByRepertoire.get(key) ?? 0;
        const existing = credits.get(requirement.id);
        if (existing) {
            existing.minutes += shares[i];
            existing.cards += cards;
        } else {
            credits.set(requirement.id, {
                requirement,
                repertoireName: repertoire.name,
                minutes: shares[i],
                cards,
            });
        }
    });

    return [...credits.values()].filter(
        (credit) =>
            credit.minutes > 0 ||
            (credit.requirement.scoreboardDisplay !== ScoreboardDisplay.Minutes &&
                credit.cards > 0),
    );
}
