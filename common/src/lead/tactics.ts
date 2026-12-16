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
 * The test rates middlegame tactics: `overall` is the middlegame tactics rating, with
 * one rating for tactical themes and one for checkmates. Results of the earlier
 * three-area test (opening, middlegame, endgame) are still accepted, so the page
 * and the lead service can be deployed in either order.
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
            (result.opening !== undefined &&
                result.middlegame !== undefined &&
                result.endgame !== undefined),
        { message: 'Needs the themes and mates ratings, or all three area ratings' },
    );

export type TacticsAssessmentResult = z.infer<typeof tacticsAssessmentResultSchema>;

/** What the guide email says about the ratings: the rating's name and its parts. */
export function describeTacticsResult(result: TacticsAssessmentResult): {
    ratingName: string;
    breakdown: string;
} {
    if (result.themes !== undefined && result.mates !== undefined) {
        return {
            ratingName: 'middlegame tactics rating',
            breakdown: `${result.themes} in tactical themes and ${result.mates} in checkmates`,
        };
    }
    return {
        ratingName: 'tactics rating',
        breakdown: `${result.opening} in opening tactics, ${result.middlegame} in the middlegame and ${result.endgame} in the endgame`,
    };
}
