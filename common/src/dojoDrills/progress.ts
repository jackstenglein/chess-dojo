import { z } from 'zod';

/**
 * The parts a member's progress in the drills is saved in, one per drill page. Blindfold Puzzles
 * and Opponent's Resource share the first one. Each is the prefix of that page's saved values in
 * the browser.
 */
export const DOJO_DRILLS_PROGRESS_PARTS = [
    'blindfold-puzzles',
    'square-color',
    'piece-vision',
    'frozen-board',
    'follow-game',
] as const;

/** One part of a member's progress. */
export type DojoDrillsProgressPart = (typeof DOJO_DRILLS_PROGRESS_PARTS)[number];

/** Verifies a request to save one part of the caller's progress in the drills. */
export const saveDojoDrillsProgressSchema = z.object({
    /** The part to save. */
    part: z.enum(DOJO_DRILLS_PROGRESS_PARTS),
    /** The saved values of the part, by name. It is stored as it is: the drills own its shape. */
    data: z.record(z.string().max(100), z.unknown()),
    /**
     * The version this save is based on, or 0 if the part was never saved. If another device
     * saved since, the request fails with 409, so the page can load, merge and save again.
     */
    baseVersion: z.number().int().nonnegative(),
});

/** A request to save one part of the caller's progress in the drills. */
export type SaveDojoDrillsProgressRequest = z.infer<typeof saveDojoDrillsProgressSchema>;

/** The response to a save. */
export interface SaveDojoDrillsProgressResponse {
    /** The new version of the part. */
    version: number;
}

/** A saved part of a member's progress. */
export interface DojoDrillsSavedPart {
    /** The saved values, by name. */
    data: Record<string, unknown>;
    /** The version of the part. */
    version: number;
}

/** The response to loading the caller's progress: the parts that have been saved. */
export interface GetDojoDrillsProgressResponse {
    parts: Partial<Record<DojoDrillsProgressPart, DojoDrillsSavedPart>>;
}
