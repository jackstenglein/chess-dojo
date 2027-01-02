import * as z from 'zod';
import { OpeningTrainingPlanLinkSchema } from './suggestions';

const openingColor = z.enum(['white', 'black']);

/** Side a repertoire is built for. */
export type OpeningColor = z.infer<typeof openingColor>;

/** Side a repertoire is built for. */
export const OpeningColor = openingColor.enum;

const openingVisibility = z.enum(['public', 'private']);

/** Visibility of a repertoire. */
export type OpeningVisibility = z.infer<typeof openingVisibility>;

/** Visibility of a repertoire. */
export const OpeningVisibility = openingVisibility.enum;

const openingAccessRole = z.enum(['VIEWER', 'EDITOR']);

/**
 * Access roles for shared repertoires.
 * Owner is implicit (not stored in the access map). No Admin / no owner transfer.
 */
export type OpeningAccessRole = z.infer<typeof openingAccessRole>;

/** Access roles for shared repertoires. */
export const OpeningAccessRole = openingAccessRole.enum;

/** Caller-facing role including owner. */
export const OpeningCallerRole = z.enum(['OWNER', 'VIEWER', 'EDITOR']);

export type OpeningCallerRole = z.infer<typeof OpeningCallerRole>;

/** Optional per-repertoire coverage overrides (threshold). */
export const OpeningCoverageOverridesSchema = z.object({
    /** Override for COVERAGE_X_PERCENT (0–100). */
    xPercent: z.number().min(0).max(100).optional(),
    /**
     * Deprecated / ignored. Coverage no longer uses a ply depth cap;
     * walks stop on min-games / cumulative % only. Kept for stored docs.
     */
    maxPly: z.number().int().positive().optional(),
});

/** Optional per-repertoire coverage overrides. */
export type OpeningCoverageOverrides = z.infer<typeof OpeningCoverageOverridesSchema>;

/**
 * Cached overall coverage stats for list pages — written when the editor
 * finishes a Lichess scan so /openings does not re-fetch explorer data.
 */
export const OpeningCoverageSummarySchema = z.object({
    /** Overall covered weight / target weight as a percent (0–100). */
    completionPercent: z.number().min(0).max(100),
    /** Gap threshold used when this summary was computed. */
    xPercent: z.number().min(0).max(100),
    /** `moveCount` of the repertoire when computed (staleness signal). */
    moveCount: z.number().int().nonnegative(),
    /** ISO-8601 time the summary was computed. */
    computedAt: z.iso.datetime(),
});

/** Cached overall coverage stats for list pages. */
export type OpeningCoverageSummary = z.infer<typeof OpeningCoverageSummarySchema>;

const provenanceSchema = z.discriminatedUnion('type', [
    z.object({
        type: z.literal('course'),
        courseType: z.string(),
        courseId: z.string(),
        chapterIndex: z.number().int().nonnegative(),
        moduleIndexes: z.number().int().nonnegative().array().optional(),
    }),
    z.object({
        type: z.literal('game'),
        cohort: z.string().optional(),
        gameId: z.string().optional(),
        externalUrl: z.string().optional(),
        throughPly: z.number().int().positive().optional(),
    }),
    z.object({
        type: z.literal('pgn'),
    }),
]);

/** Provenance metadata for the last snapshot/add into a repertoire. */
export type OpeningProvenance = z.infer<typeof provenanceSchema>;

/** Verifies an Opening repertoire as stored in DynamoDB. */
export const OpeningRepertoireSchema = z.object({
    /** Username of the owner (Dynamo HASH). */
    owner: z.string().min(1),

    /** Repertoire id — ULID/UUID (Dynamo RANGE). */
    id: z.string().min(1),

    /** Display name. */
    name: z.string().trim().min(1).max(100),

    /** Color this repertoire is for. */
    color: openingColor,

    /** Whether the repertoire is active (drills / leave-book compare). */
    active: z.boolean(),

    /** Public link vs private (owner and invitees only). */
    visibility: openingVisibility,

    /** Full PGN tree including comments, NAGs, and variations. */
    pgn: z.string(),

    /** Server-maintained count of moves across all branches. */
    moveCount: z.number().int().nonnegative(),

    /**
     * Map from invitee username → VIEWER | EDITOR.
     * Owner is implicit and must not appear in this map.
     */
    access: z.record(z.string(), openingAccessRole).optional(),

    /**
     * Ignored coverage gap keys: `${normalizedFen}|${san}`.
     * Persist forever until the user restores them.
     */
    ignoredGaps: z.string().array().optional(),

    /** Optional coverage overrides for this repertoire. */
    coverage: OpeningCoverageOverridesSchema.optional(),

    /** Cached overall coverage completion for list pages (no live explorer). */
    coverageSummary: OpeningCoverageSummarySchema.optional(),

    /** Optional last-snapshot / add provenance. */
    provenance: provenanceSchema.optional(),

    /**
     * Set when the repertoire was created from a suggested training plan task. Editing
     * time is logged to this task. Survives renames; removed only by deleting the repertoire.
     */
    trainingPlan: OpeningTrainingPlanLinkSchema.optional(),

    /** GSI1 HASH: `${owner}#${color}`. */
    ownerColor: z.string().optional(),

    /** ISO-8601 creation time. */
    createdAt: z.iso.datetime(),

    /** ISO-8601 last update time. */
    updatedAt: z.iso.datetime(),

    /** Schema version for forward migrations. Start at 1. */
    schemaVersion: z.literal(1).default(1),
});

/** An Opening repertoire owned by a user. */
export type OpeningRepertoire = z.output<typeof OpeningRepertoireSchema>;

/** Summary fields for list endpoints. */
export const OpeningRepertoireSummarySchema = OpeningRepertoireSchema.pick({
    owner: true,
    id: true,
    name: true,
    color: true,
    active: true,
    visibility: true,
    moveCount: true,
    coverage: true,
    coverageSummary: true,
    trainingPlan: true,
    createdAt: true,
    updatedAt: true,
});

/** A lightweight repertoire list item. */
export type OpeningRepertoireSummary = z.infer<typeof OpeningRepertoireSummarySchema>;

/** Verifies a denormalized share index row (`{stage}-openings-shares`). */
export const OpeningShareSchema = z.object({
    /** Invitee username (HASH). */
    username: z.string().min(1),

    /** `${owner}#${id}` (RANGE). */
    repertoireKey: z.string().min(1),

    owner: z.string().min(1),
    repertoireId: z.string().min(1),
    role: openingAccessRole,
    color: openingColor,
    name: z.string(),
    updatedAt: z.iso.datetime(),
});

/** A denormalized share index row. */
export type OpeningShare = z.infer<typeof OpeningShareSchema>;

/** Verifies an SRS card row (`{stage}-openings-srs`). */
export const OpeningSrsCardSchema = z.object({
    /** `${owner}#${repertoireId}` (HASH). */
    pk: z.string().min(1),

    /** Normalized FEN (RANGE). */
    fen: z.string().min(1),

    ease: z.number(),
    intervalDays: z.number(),
    dueAt: z.iso.datetime(),
    reps: z.number().int().nonnegative(),
    lapses: z.number().int().nonnegative(),
    updatedAt: z.iso.datetime(),
});

/** An SRS drill card for a repertoire position. */
export type OpeningSrsCard = z.infer<typeof OpeningSrsCardSchema>;

/**
 * Builds the GSI1 hash key for listing/budgeting by color.
 */
export function ownerColorKey(owner: string, color: OpeningColor): string {
    return `${owner}#${color}`;
}

/**
 * Builds the shares-table range key.
 */
export function repertoireShareKey(owner: string, id: string): string {
    return `${owner}#${id}`;
}

/**
 * Builds the SRS table partition key.
 */
export function srsPartitionKey(owner: string, repertoireId: string): string {
    return `${owner}#${repertoireId}`;
}

/**
 * Builds an ignored-gap key from a normalized FEN and SAN.
 */
export function ignoredGapKey(normalizedFen: string, san: string): string {
    return `${normalizedFen}|${san}`;
}
