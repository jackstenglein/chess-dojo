import { z } from 'zod';

/**
 * The code a visitor gets after the tactics test on the /tactics page, and what it
 * takes off. The page shows it and the lead service emails it, so it lives here.
 * It must exist as a Stripe promotion code with exactly this name.
 */
export const TACTICS_COUPON = {
    code: 'TACTICS20',
    percentOff: 20,
} as const;

const ratingSchema = z.number().int().min(0).max(4000);

/**
 * The ratings a visitor sends with their email when they ask for the tactics guide.
 * There are three tests: Openings (`opening`), Middlegames (`middlegame`, with one
 * rating for tactical themes and one for checkmates) and Endgames (`endgame`). A
 * visitor may have finished any of them; `overall` is the average of those done.
 * A Middlegames-only result from before the three tests (`overall`, `themes`, `mates`)
 * is still accepted, so the page and the lead service can be deployed in either order.
 */
export const tacticsAssessmentResultSchema = z
    .object({
        overall: ratingSchema,
        themes: ratingSchema.optional(),
        mates: ratingSchema.optional(),
        opening: ratingSchema.optional(),
        middlegame: ratingSchema.optional(),
        endgame: ratingSchema.optional(),
    })
    .refine(
        (result) =>
            (result.themes !== undefined && result.mates !== undefined) ||
            result.opening !== undefined ||
            result.middlegame !== undefined ||
            result.endgame !== undefined,
        { message: 'Needs the rating of at least one test' },
    );

export type TacticsAssessmentResult = z.infer<typeof tacticsAssessmentResultSchema>;

const TESTS = [
    { key: 'opening', name: 'Openings', phrase: 'in opening tactics' },
    { key: 'middlegame', name: 'Middlegames', phrase: 'in the middlegame' },
    { key: 'endgame', name: 'Endgames', phrase: 'in the endgame' },
] as const;

/** What the guide email says about the ratings: the rating's name and its parts. */
export function describeTacticsResult(result: TacticsAssessmentResult): {
    ratingName: string;
    breakdown: string;
} {
    const done = TESTS.filter(({ key }) => result[key] !== undefined);
    const parts = done.map(({ key, phrase }) => `${result[key]} ${phrase}`);
    if (done.length === 3) {
        return {
            ratingName: 'tactics rating',
            breakdown: `${parts[0]}, ${parts[1]} and ${parts[2]}`,
        };
    }
    if (done.length === 2) {
        return { ratingName: 'tactics rating', breakdown: `${parts[0]} and ${parts[1]}` };
    }
    if (result.themes !== undefined && result.mates !== undefined) {
        return {
            ratingName: 'tactics rating',
            breakdown: `${result.themes} in tactical themes and ${result.mates} in checkmates`,
        };
    }
    const only = done[0] ?? TESTS[1];
    return {
        ratingName: `${only.key} tactics rating`,
        breakdown: `from the 12-puzzle ${only.name} test`,
    };
}
