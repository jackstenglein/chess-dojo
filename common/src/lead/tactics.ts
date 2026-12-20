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

/** A random id the page makes: letters, digits and dashes. */
const idSchema = z
    .string()
    .min(8)
    .max(64)
    .regex(/^[A-Za-z0-9-]+$/);

/**
 * The id the /tactics page keeps for a visitor in their browser. Every run they
 * finish carries it, and so does their guide request, so their runs can be matched
 * to their email once they give it.
 */
export const tacticsVisitorIdSchema = idSchema;

/** One answer in a run of the tactics test. */
export const tacticsRunAnswerSchema = z.object({
    area: z.enum(['openings', 'themes', 'mates', 'endgames']),
    puzzleId: z.string().max(64),
    /** The puzzle's rating. */
    rating: ratingSchema,
    solverMoves: z.number().int().min(1).max(20),
    solved: z.boolean(),
    /** Seconds the visitor took. */
    seconds: z.number().min(0).max(86400),
    /** The puzzle's average solve time, in seconds. */
    referenceSeconds: z.number().min(0).max(86400).optional(),
});

/** What the /tactics page sends when a visitor finishes a test, email or not. */
export const tacticsRunSchema = z.object({
    visitorId: tacticsVisitorIdSchema,
    /** Made by the page when the run finishes, so sending it twice stores it once. */
    runId: idSchema,
    test: z.enum(['openings', 'middlegames', 'endgames']),
    /** The rating the page showed for the test. */
    rating: ratingSchema,
    /** One standard deviation of that rating. */
    sd: z.number().int().min(0).max(4000),
    /** The Middlegames test's ratings for themes and for mates. */
    areas: z.record(z.string().max(20), ratingSchema).optional(),
    answers: z.array(tacticsRunAnswerSchema).min(1).max(20),
    attribution: z.record(z.string(), z.string().max(200)).optional(),
});

export type TacticsRun = z.infer<typeof tacticsRunSchema>;
