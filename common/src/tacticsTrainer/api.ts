import { z } from 'zod';

/** The three Tactics Forger tabs, each with its own rating and rank. */
export const tacticsForgerTracks = ['tactics', 'openings', 'endgames'] as const;

/** A player's standing in one Tactics Forger tab. */
const trackSummarySchema = z.object({
    /** Unique puzzles in this tab solved on the first try. */
    solved: z.number().int().nonnegative(),
    /** The tab's rating, or null before any puzzle in the tab has been played. */
    rating: z.number().nullable(),
    /** The tab's rank name (e.g. "Grasshopper"). */
    rank: z.string().max(40),
    /** Average puzzle score (0-1) over the last 100 puzzles in this tab, or null before any. */
    accuracy: z.number().min(0).max(1).nullable().optional(),
});

/**
 * The numbers shown on the Tactics Forger leaderboard. The app computes them from the
 * player's progress and sends them with every save.
 */
export const tacticsForgerSummarySchema = z.object({
    /** Unique puzzles solved on the first try, across all tabs. */
    solved: z.number().int().nonnegative(),
    /** Ladder sets cleared (8/10 or better). */
    setsCleared: z.number().int().nonnegative(),
    /** Stars earned across all ladder sets. */
    stars: z.number().int().nonnegative(),
    /** Puzzle attempts played. */
    attempts: z.number().int().nonnegative(),
    /** Share of attempts solved on the first try, 0–1, or null with no attempts. */
    accuracy: z.number().min(0).max(1).nullable(),
    /** Average time per puzzle in milliseconds, or null with no attempts. */
    avgMs: z.number().nonnegative().nullable(),
    /** Experience points. */
    xp: z.number().nonnegative(),
    /** Per-tab solved count, rating and rank. */
    tracks: z.object({
        tactics: trackSummarySchema,
        openings: trackSummarySchema,
        endgames: trackSummarySchema,
    }),
    /**
     * The player's latest first-time set clears (newest last, at most 5), for the news feed.
     * Older app versions leave it out.
     */
    recentClears: z
        .array(
            z.object({
                /** The ladder's name, e.g. "Forks" or "1.e4". */
                name: z.string().max(80),
                /** The tab the ladder is in. */
                track: z.enum(tacticsForgerTracks),
                /** The set's number in its ladder (1-based). */
                set: z.number().int().positive(),
                /** Stars earned, 1-3. */
                stars: z.number().int().min(1).max(3),
                /** Share of the set's puzzles solved first try, 0-1. */
                accuracy: z.number().min(0).max(1).optional(),
                /** When it was cleared, in epoch milliseconds. */
                at: z.number().int().nonnegative(),
            }),
        )
        .max(5)
        .optional(),
    /**
     * How the player's overall rating moved at the last weekly update. Left out until they've been
     * rated in every tab for a whole week, and by older app versions.
     */
    ratingChange: z
        .object({
            /** The update it's for, in epoch milliseconds. */
            at: z.number().int().nonnegative(),
            /** Points gained (or lost, if negative) on the Dojo scale. */
            overall: z.number().int(),
        })
        .optional(),
});

/** The numbers shown on the Tactics Forger leaderboard. */
export type TacticsForgerSummary = z.infer<typeof tacticsForgerSummarySchema>;

/** Verifies a request to save the caller's Tactics Forger progress. */
export const saveTacticsForgerProgressSchema = z.object({
    /**
     * The app's whole saved state (ladders, puzzle records, sessions, settings). It is
     * stored as-is; the app owns its shape.
     */
    progress: z.record(z.string(), z.unknown()),
    /**
     * The version this save is based on: the version returned by the last load or save,
     * or 0 when the caller has never saved. A mismatch means another device saved first,
     * and the request fails with 409 so the app can load, merge and save again.
     */
    baseVersion: z.number().int().nonnegative(),
    /** The leaderboard numbers for this progress. */
    summary: tacticsForgerSummarySchema,
});

/** A request to save the caller's Tactics Forger progress. */
export type SaveTacticsForgerProgressRequest = z.infer<typeof saveTacticsForgerProgressSchema>;

/** The response to a save. */
export interface SaveTacticsForgerProgressResponse {
    /** The new version. Send it as `baseVersion` with the next save. */
    version: number;
    /** When the progress was saved, as an ISO timestamp. */
    updatedAt: string;
}

/** The response to loading the caller's Tactics Forger progress. */
export interface GetTacticsForgerProgressResponse {
    /** The saved state, or null when the caller has never saved. */
    progress: Record<string, unknown> | null;
    /** The saved version, or 0 when the caller has never saved. */
    version: number;
    /** When the progress was last saved, as an ISO timestamp. */
    updatedAt?: string;
}

/** One player on the Tactics Forger leaderboard. */
export interface TacticsForgerLeaderboardRow extends TacticsForgerSummary {
    /** The player's username. */
    username: string;
    /** The player's display name. */
    displayName: string;
    /** The player's current Dojo cohort, if any. */
    cohort?: string;
    /** When the player last saved, as an ISO timestamp. */
    updatedAt: string;
}

/** The response to loading the Tactics Forger leaderboard. */
export interface GetTacticsForgerLeaderboardResponse {
    /** Every player who has saved Tactics Forger progress. */
    players: TacticsForgerLeaderboardRow[];
}

/** Verifies a vote on a Tactics Forger puzzle. */
export const voteTacticsForgerPuzzleSchema = z.object({
    /** The Lichess puzzle id. */
    puzzleId: z.string().regex(/^[A-Za-z0-9]{1,16}$/),
    /** 1 for thumbs up, -1 for thumbs down, 0 to take the vote back. */
    vote: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
    /** Where the puzzle is in the app (tab prefix + theme key, e.g. "op:w_e4"), so it can be found. */
    key: z.string().max(60),
    /** The puzzle's rating. */
    rating: z.number().int().min(0).max(4000),
});

/** A vote on a Tactics Forger puzzle. */
export type VoteTacticsForgerPuzzleRequest = z.infer<typeof voteTacticsForgerPuzzleSchema>;

/** The votes on one Tactics Forger puzzle. */
export interface TacticsForgerPuzzleVotes {
    /** The Lichess puzzle id. */
    puzzleId: string;
    /** Where the puzzle is in the app (tab prefix + theme key). */
    key: string;
    /** The puzzle's rating. */
    rating: number;
    /** Thumbs up. */
    up: number;
    /** Thumbs down. */
    down: number;
}

/** A puzzle an admin took out of the app. Players' saved progress on it is kept. */
export interface TacticsForgerRemovedPuzzle {
    /** The Lichess puzzle id. */
    puzzleId: string;
    /** Where the puzzle is in the app (tab prefix + theme key). */
    key: string;
    /** The puzzle's rating. */
    rating: number;
    /** When it was removed, as an ISO timestamp. */
    removedAt: string;
    /** The admin who removed it. */
    removedBy: string;
}

/** The response to loading Tactics Forger puzzle votes. */
export interface GetTacticsForgerPuzzleVotesResponse {
    /** Every puzzle with at least one vote, not counting removed puzzles. */
    puzzles: TacticsForgerPuzzleVotes[];
    /** The caller's own votes: puzzle id to 1 or -1. */
    mine: Record<string, 1 | -1>;
    /** Puzzles an admin removed. The app skips them. */
    removed: TacticsForgerRemovedPuzzle[];
}

/** Verifies an admin's request to remove a Tactics Forger puzzle from the app, or put it back. */
export const removeTacticsForgerPuzzleSchema = z.object({
    /** The Lichess puzzle id. */
    puzzleId: z.string().regex(/^[A-Za-z0-9]{1,16}$/),
    /** True to remove the puzzle, false to put it back. */
    removed: z.boolean(),
    /** Where the puzzle is in the app (tab prefix + theme key). */
    key: z.string().max(60),
    /** The puzzle's rating. */
    rating: z.number().int().min(0).max(4000),
});

/** An admin's request to remove a Tactics Forger puzzle, or put it back. */
export type RemoveTacticsForgerPuzzleRequest = z.infer<typeof removeTacticsForgerPuzzleSchema>;

/** Something a player did, shown in the Tactics Forger news feed. */
export type TacticsForgerFeedEvent =
    | {
          type: 'set';
          /** The ladder's name. */
          name: string;
          /** The tab the ladder is in. */
          track: (typeof tacticsForgerTracks)[number];
          /** The set's number in its ladder. */
          set: number;
          /** Stars earned, 1-3. */
          stars: number;
          /** Share of the set's puzzles solved first try, 0-1 (older app versions leave it out). */
          accuracy?: number;
      }
    | {
          type: 'rank';
          /** The tab the rank is in. */
          track: (typeof tacticsForgerTracks)[number];
          /** The new rank's name. */
          rank: string;
      }
    | {
          /** The whole Dojo reached a tier (posted as username "dojo"). */
          type: 'milestone';
          /** 'both': puzzles and sets both reached (older cards name one total). */
          stat: 'both' | 'solved' | 'setsCleared';
          /** The tier's name, e.g. "Iron". */
          tier: string;
          /** The tier's puzzles threshold ('both'), or the one total's threshold. */
          value: number;
      };

/**
 * Dojo-wide milestone tiers: [name, puzzles solved, sets cleared]. Every Tactics Forger
 * player's totals added up; reaching both of a tier's totals posts a highlighted newsfeed card.
 */
export const tacticsForgerDojoTiers: [string, number, number][] = [
    ['Pebble', 20000, 2000],
    ['Wood', 50000, 5000],
    ['Stone', 100000, 10000],
    ['Copper', 200000, 20000],
    ['Bronze', 350000, 35000],
    ['Iron', 500000, 50000],
    ['Silver', 750000, 75000],
    ['Gold', 1000000, 100000],
    ['Platinum', 1500000, 150000],
    ['Diamond', 2500000, 250000],
    ['Emerald', 3500000, 350000],
    ['Ruby', 5000000, 500000],
    ['Sapphire', 7500000, 750000],
    ['Crystal', 10000000, 1000000],
    ['Legend', 15000000, 1500000],
];

/** One item in the Tactics Forger news feed. */
export type TacticsForgerFeedItem = TacticsForgerFeedEvent & {
    /** The player's username. */
    username: string;
    /** The player's display name. */
    displayName: string;
    /** The player's Dojo cohort, if any. */
    cohort?: string;
    /** When it happened, as an ISO timestamp. */
    createdAt: string;
};

/** The response to loading the Tactics Forger news feed. */
export interface GetTacticsForgerFeedResponse {
    /** The items, newest first. */
    items: TacticsForgerFeedItem[];
    /** Pass as `before` to get the next (older) page; absent on the last page. */
    next?: string;
}

/** Which page of the feed to get. */
export interface GetTacticsForgerFeedRequest {
    /** 'milestones' for only Dojo milestones. */
    kind?: 'all' | 'milestones';
    /** A previous response's `next`. */
    before?: string;
    /** Items per page, 1-60. */
    limit?: number;
}

/** The median Tactics Forger ratings of the players in one Dojo cohort. */
export interface TacticsForgerCohortRatings {
    /** The Dojo cohort, e.g. "1200-1300". */
    cohort: string;
    /** Players in the cohort with at least one rated tab. */
    players: number;
    /** The median rating of each tab, or null when too few players have played it. */
    median: {
        tactics: number | null;
        openings: number | null;
        endgames: number | null;
    };
}

/**
 * The response to loading the public Tactics Forger cohort ratings. Only cohorts
 * with enough players are listed, and no player is named.
 */
export interface GetTacticsForgerCohortRatingsResponse {
    cohorts: TacticsForgerCohortRatings[];
}
