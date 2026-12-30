import { z } from 'zod';

/** The drills inside Dojo Drills. */
export const DOJO_DRILLS = ['puzzles', 'resource'] as const;

/** A drill inside Dojo Drills: Blindfold Puzzles or Opponent's Resource. */
export type DojoDrill = (typeof DOJO_DRILLS)[number];

/** How many levels each drill has. */
export const DOJO_DRILLS_LEVELS = 6;

/** The most events sent at once. */
export const DOJO_DRILLS_EVENTS_MAX = 25;

/** What a player can do that is recorded. */
export const DOJO_DRILLS_EVENT_TYPES = [
    /** Opened the Dojo Drills page. */
    'open',
    /** Opened a drill. */
    'drill',
    /** Started a set. */
    'setStart',
    /** Finished a puzzle: solved, out of lives or skipped. */
    'puzzle',
    /** Finished a set. */
    'setEnd',
    /** Opened the analysis board. */
    'analyze',
    /** Had the position read out. */
    'listen',
    /** Spent time on the page (sent every 30 seconds of use). */
    'time',
] as const;

const milliseconds = z.number().int().min(0).max(86_400_000);
const count = z.number().int().min(0).max(1000);

/** Verifies one thing a player did in Dojo Drills. */
export const dojoDrillsEventSchema = z.object({
    /** A random id, so an event that is sent twice is saved once. */
    id: z.uuid(),
    /** When it happened, in ISO format. */
    at: z.iso.datetime(),
    type: z.enum(DOJO_DRILLS_EVENT_TYPES),
    drill: z.enum(DOJO_DRILLS).optional(),
    level: z.number().int().min(1).max(DOJO_DRILLS_LEVELS).optional(),
    /** The number of the set in its level. */
    set: z.number().int().min(1).max(1000).optional(),
    puzzleId: z.string().min(1).max(20).optional(),
    /** The puzzle's rating. */
    rating: z.number().int().min(0).max(5000).optional(),
    result: z.enum(['solved', 'missed', 'skipped']).optional(),
    /** How long the puzzle took, or the time spent on the page. */
    ms: milliseconds.optional(),
    /** How long the pieces were in view in Blindfold Puzzles. */
    boardMs: milliseconds.optional(),
    peeks: count.optional(),
    /** Wrong moves before the puzzle ended. */
    misses: count.optional(),
    hint: z.boolean().optional(),
    /** The points of a finished set. */
    score: z.number().int().min(0).max(100_000).optional(),
    /** How many puzzles of a finished set were solved. */
    solved: count.optional(),
    /** Whether the set was finished with lives left. */
    cleared: z.boolean().optional(),
});

/** One thing a player did in Dojo Drills. */
export type DojoDrillsEvent = z.infer<typeof dojoDrillsEventSchema>;

/** Verifies a request to record what a player did. */
export const recordDojoDrillsEventsSchema = z.object({
    events: z.array(dojoDrillsEventSchema).min(1).max(DOJO_DRILLS_EVENTS_MAX),
});

/** A request to record what a player did. */
export type RecordDojoDrillsEventsRequest = z.infer<typeof recordDojoDrillsEventsSchema>;

/** The ranges of days the admin page can show. */
export const DOJO_DRILLS_STATS_DAYS = [7, 30, 90] as const;

/** Verifies a request for the usage of Dojo Drills. */
export const getDojoDrillsStatsSchema = z.object({
    /** How many days back to count, today included. */
    days: z.coerce
        .number()
        .int()
        .refine((d) => (DOJO_DRILLS_STATS_DAYS as readonly number[]).includes(d))
        .default(30),
});

/** How puzzles went: in a drill, or at one of its levels. */
export interface DojoDrillsPuzzleStats {
    players: number;
    /** Puzzles finished: solved, out of lives or skipped. */
    puzzles: number;
    solved: number;
    skipped: number;
    /** Solved with no wrong move, hint or peek. */
    clean: number;
    /** The middle solve time, in milliseconds. 0 if nothing was solved. */
    medianMs: number;
}

/** The usage of one drill. */
export interface DojoDrillsDrillStats extends DojoDrillsPuzzleStats {
    drill: DojoDrill;
    setsStarted: number;
    setsFinished: number;
    setsCleared: number;
    analyzed: number;
    listened: number;
    levels: (DojoDrillsPuzzleStats & { level: number })[];
}

/** The usage of Dojo Drills. Days are UTC days. */
export interface DojoDrillsStats {
    days: number;
    generatedAt: string;
    /** Members who opened Dojo Drills. */
    players: number;
    /** Members who were there on two or more days. */
    returning: number;
    puzzles: number;
    minutes: number;
    daily: { date: string; players: number; puzzles: number; minutes: number }[];
    drills: DojoDrillsDrillStats[];
    /** The puzzles missed or skipped most often. */
    hardest: {
        drill: DojoDrill;
        puzzleId: string;
        rating: number;
        tries: number;
        failed: number;
    }[];
}
