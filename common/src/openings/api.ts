import * as z from 'zod';
import {
    OpeningAccessRole,
    OpeningCallerRole,
    OpeningColor,
    OpeningCoverageOverridesSchema,
    OpeningCoverageSummarySchema,
    OpeningRepertoireSchema,
    OpeningRepertoireSummarySchema,
    OpeningVisibility,
} from './database';

const colorSchema = z.enum(OpeningColor);
const visibilitySchema = z.enum(OpeningVisibility);
const accessRoleSchema = z.enum(OpeningAccessRole);

/** Verifies a request to create a repertoire. */
export const CreateOpeningRepertoireSchema = z.object({
    name: z.string().trim().min(1).max(100),
    color: colorSchema,
    active: z.boolean().optional(),
    pgn: z.string().optional(),
    visibility: visibilitySchema.optional(),
});

/** A request to create a repertoire. */
export type CreateOpeningRepertoireRequest = z.infer<typeof CreateOpeningRepertoireSchema>;

/** Verifies a partial update to a repertoire. */
export const UpdateOpeningRepertoireSchema = z
    .object({
        name: z.string().trim().min(1).max(100).optional(),
        active: z.boolean().optional(),
        visibility: visibilitySchema.optional(),
        /** Full tree with comments/NAGs. */
        pgn: z.string().optional(),
        /** Per-repertoire coverage overrides (e.g. gap cumulative % threshold). */
        coverage: OpeningCoverageOverridesSchema.optional(),
        /** Cached overall coverage completion for list pages. */
        coverageSummary: OpeningCoverageSummarySchema.optional(),
        /** Optimistic concurrency — must match current `updatedAt`. */
        expectedUpdatedAt: z.iso.datetime().optional(),
    })
    .refine(
        (val) =>
            val.name !== undefined ||
            val.active !== undefined ||
            val.visibility !== undefined ||
            val.pgn !== undefined ||
            val.coverage !== undefined ||
            val.coverageSummary !== undefined,
        { message: 'At least one field to update is required' },
    );

/** A request to update a repertoire. */
export type UpdateOpeningRepertoireRequest = z.infer<typeof UpdateOpeningRepertoireSchema>;

/** Verifies a request to set the access map (Core+ owner). */
export const ShareOpeningRepertoireSchema = z.object({
    owner: z.string().min(1),
    id: z.string().min(1),
    /** Username → VIEWER | EDITOR only. */
    access: z.record(z.string(), accessRoleSchema),
});

/** A request to share a repertoire. */
export type ShareOpeningRepertoireRequest = z.infer<typeof ShareOpeningRepertoireSchema>;

/** Verifies a request to snapshot a course chapter into a repertoire. */
export const FromCourseSchema = z.object({
    courseType: z.string().min(1),
    courseId: z.string().min(1),
    chapterIndex: z.number().int().nonnegative(),
    moduleIndexes: z.number().int().nonnegative().array().optional(),
});

/** A request to snapshot course content into a repertoire. */
export type FromCourseRequest = z.infer<typeof FromCourseSchema>;

const fromGameSourceSchema = z.union([
    z.object({
        cohort: z.string().min(1),
        id: z.string().min(1),
    }),
    z.object({
        externalUrl: z.url(),
    }),
]);

/** Verifies a request to add game moves through a clicked ply. */
export const FromGameSchema = z.object({
    targetOwner: z.string().min(1),
    targetId: z.string().min(1),
    game: fromGameSourceSchema,
    /** Inclusive ply of the clicked move. */
    throughPly: z.number().int().positive(),
    /** Side being added as repertoire color. */
    color: colorSchema,
    /** Client-computed SAN preview; server re-validates against the game PGN. */
    previewSans: z.string().min(1).array(),
});

/** A request to add moves from a game into a repertoire. */
export type FromGameRequest = z.infer<typeof FromGameSchema>;

/** Verifies a request to add/remove ignored coverage gap keys. */
export const UpdateIgnoredGapsSchema = z
    .object({
        add: z.string().min(1).array().optional(),
        remove: z.string().min(1).array().optional(),
    })
    .refine((val) => (val.add?.length ?? 0) > 0 || (val.remove?.length ?? 0) > 0, {
        message: 'add or remove is required',
    });

/** A request to update ignored gaps. */
export type UpdateIgnoredGapsRequest = z.infer<typeof UpdateIgnoredGapsSchema>;

const srsRatingSchema = z.union([
    z.literal(0),
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
]);

/** An SRS review rating (SM-2 quality 0–5). */
export type OpeningSrsRating = z.infer<typeof srsRatingSchema>;

/** A single SRS review item. */
export const OpeningSrsReviewItemSchema = z.object({
    repertoireOwner: z.string().min(1),
    repertoireId: z.string().min(1),
    fen: z.string().min(1),
    rating: srsRatingSchema,
});

/** A single SRS review item. */
export type OpeningSrsReviewItem = z.infer<typeof OpeningSrsReviewItemSchema>;

/** Verifies a batch SRS review request. */
export const OpeningSrsReviewSchema = z.object({
    items: OpeningSrsReviewItemSchema.array().min(1),
});

/** A batch SRS review request. */
export type OpeningSrsReviewRequest = z.infer<typeof OpeningSrsReviewSchema>;

/** Verifies a session-complete request (drill/cover/practice → progress). */
export const CompleteOpeningSessionSchema = z.object({
    kind: z.enum(['drill', 'cover', 'practice']),
    /** Deep-linked Opening requirement id, when completing from the training plan. */
    requirementId: z.string().optional(),
    cohort: z.string().min(1),
    minutesSpent: z.number().nonnegative(),
    /** Increment for unitScore progress. */
    countIncrement: z.number().int().positive().optional(),
    srsReviews: OpeningSrsReviewItemSchema.array().optional(),
});

/** A request to complete an Openings session. */
export type CompleteOpeningSessionRequest = z.infer<typeof CompleteOpeningSessionSchema>;

/** Verifies an optional server-assist first-deviation compare request. */
export const CompareOpeningsSchema = z.object({
    color: colorSchema,
    /** Game mainline SANs (or FENs) to compare against active repertoires. */
    sans: z.string().min(1).array(),
});

/** A request to compare a game line to active repertoires. */
export type CompareOpeningsRequest = z.infer<typeof CompareOpeningsSchema>;

/** Response for a single repertoire fetch/update. */
export const OpeningRepertoireResponseSchema = z.object({
    repertoire: OpeningRepertoireSchema,
    accessRole: OpeningCallerRole.optional(),
    moveCount: z.number().int().nonnegative(),
    colorMoveCount: z.number().int().nonnegative(),
    /** `null` = unlimited (Core+). */
    colorCap: z.number().int().nonnegative().nullable(),
});

/** Response for a single repertoire fetch/update. */
export type OpeningRepertoireResponse = z.infer<typeof OpeningRepertoireResponseSchema>;

/** Response for list endpoints. */
export const OpeningRepertoireListResponseSchema = z.object({
    repertoires: OpeningRepertoireSummarySchema.array(),
});

/** Response for list endpoints. */
export type OpeningRepertoireListResponse = z.infer<typeof OpeningRepertoireListResponseSchema>;

/** Response for the budget endpoint. */
export const OpeningBudgetResponseSchema = z.object({
    color: colorSchema,
    colorMoveCount: z.number().int().nonnegative(),
    /** `null` = unlimited (Core+). */
    colorCap: z.number().int().nonnegative().nullable(),
    remaining: z.number().int().nullable(),
});

/** Response for the budget endpoint. */
export type OpeningBudgetResponse = z.infer<typeof OpeningBudgetResponseSchema>;
