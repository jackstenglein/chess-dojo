import { z } from 'zod';

/** The drills inside Dojo Drills that are made of puzzles. */
export const DOJO_DRILLS = ['puzzles', 'resource', 'frozen', 'games'] as const;

/** A drill made of puzzles: Blindfold Puzzles, Opponent's Resource, Stepping Stone or Deep Visualization. */
export type DojoDrill = (typeof DOJO_DRILLS)[number];

/** The drills of the Vision Trainer that are played in runs, for a score. */
export const VISION_RUNS = ['colors', 'vision', 'mates'] as const;

/** A drill played in runs: Square Color, Piece Vision or Mate in One. */
export type VisionRun = (typeof VISION_RUNS)[number];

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
    /** Finished a run of Square Color, Piece Vision or Mate in One. */
    'run',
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
    /** The drill of a run. */
    run: z.enum(VISION_RUNS).optional(),
    /** Whether a run was against the clock. Only these count for the averages. */
    timed: z.boolean().optional(),
    /** How long a timed run was, in seconds. Scores of different lengths are never averaged together. */
    seconds: z.number().int().min(1).max(3600).optional(),
    /** Whether coordinates were beside the board, in a run or a puzzle. Averages keep the two apart. */
    coords: z.boolean().optional(),
    level: z.number().int().min(1).max(DOJO_DRILLS_LEVELS).optional(),
    /** The number of the set in its level. */
    set: z.number().int().min(1).max(1000).optional(),
    /** The puzzle, or in Deep Visualization the game: its players, event and move. */
    puzzleId: z.string().min(1).max(200).optional(),
    /** The puzzle's rating. */
    rating: z.number().int().min(0).max(5000).optional(),
    result: z.enum(['solved', 'missed', 'skipped']).optional(),
    /** How long the puzzle took, or the time spent on the page. */
    ms: milliseconds.optional(),
    /** How long the pieces were in view in Blindfold Puzzles. */
    boardMs: milliseconds.optional(),
    peeks: count.optional(),
    /** Wrong moves before the puzzle ended, or wrong answers in a run. */
    misses: count.optional(),
    hint: z.boolean().optional(),
    /** Whether Blindfold Puzzles was in hard mode, where the pieces are never shown. */
    hard: z.boolean().optional(),
    /** How many moves had to be pictured, in Stepping Stone and Deep Visualization. */
    moves: count.optional(),
    /** The points of a finished set or run. */
    score: z.number().int().min(0).max(100_000).optional(),
    /** How many puzzles of a finished set, or questions of a run, were solved. */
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

/** How the puzzles of a drill went for one cohort, in one way of playing. */
export interface DojoDrillsCohortStats {
    cohort: string;
    hard: boolean;
    coords: boolean;
    players: number;
    puzzles: number;
    /** Percent solved without help. Each player counts once, with their own percentage. */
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
    /** Lowest cohort first. Only puzzles saved with a cohort count. */
    cohorts: DojoDrillsCohortStats[];
}

/** How the timed runs of one cohort went. */
export interface VisionCohortStats {
    cohort: string;
    players: number;
    runs: number;
    /** The average score. Each player counts once, with the average of their own runs. */
    average: number;
}

/** How the timed runs of one drill and one length went, by cohort. Runs with coordinates are apart. */
export interface VisionRunStats {
    run: VisionRun;
    /** The length of the runs, in seconds. */
    seconds: number;
    /** Whether these are the runs with coordinates. */
    coords: boolean;
    players: number;
    runs: number;
    /** Lowest cohort first. Cohorts without runs are left out. */
    cohorts: VisionCohortStats[];
}

/** How much one drill is used, whether it is made of puzzles or played in runs. */
export interface DrillUsage {
    drill: DojoDrill | VisionRun;
    /** Members who opened it or did something in it. */
    players: number;
    opened: number;
    /** Puzzles or runs finished. */
    finished: number;
    minutes: number;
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
    /** Every drill that was used, the one with the most time first. */
    usage: DrillUsage[];
    drills: DojoDrillsDrillStats[];
    /** Scores of the Vision Trainer by cohort: one entry for each drill, run length and choice of coordinates that was played. */
    runs: VisionRunStats[];
    /** The puzzles missed or skipped most often. */
    hardest: {
        drill: DojoDrill;
        puzzleId: string;
        rating: number;
        tries: number;
        failed: number;
    }[];
}
