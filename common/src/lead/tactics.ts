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

/** The ratings a visitor sends with their email when they ask for the tactics guide. */
export const tacticsAssessmentResultSchema = z.object({
    overall: ratingSchema,
    opening: ratingSchema,
    middlegame: ratingSchema,
    endgame: ratingSchema,
});

export type TacticsAssessmentResult = z.infer<typeof tacticsAssessmentResultSchema>;
