import { z } from 'zod';
import { fideDpTable } from '../ratings/performanceRating';
import { visitorNameSchema } from './dailyMixName';

/** The three sets of a day, easiest first. */
export const DAILY_MIX_LEVELS = ['easy', 'medium', 'hard'] as const;
export type DailyMixLevel = (typeof DAILY_MIX_LEVELS)[number];

/** The two kinds of puzzles, half of each set. Which is which stays secret until the set is finished. */
export const DAILY_MIX_KINDS = ['tactical', 'positional'] as const;
export type DailyMixKind = (typeof DAILY_MIX_KINDS)[number];

/** How many puzzles a set has. */
export const DAILY_MIX_SIZE = 8;

/** The time on the clock at the start of a set. Puzzles left when it is up count as wrong. */
export const DAILY_MIX_LIMIT_MS = 10 * 60 * 1000;

/** The time added to the clock after every answer, right or wrong. */
export const DAILY_MIX_INCREMENT_MS = 30 * 1000;

/** Returns the time left on the clock after the given answers. */
export function dailyMixTimeLeft(answers: { ms: number }[]): number {
    return answers.reduce((left, { ms }) => left - ms + DAILY_MIX_INCREMENT_MS, DAILY_MIX_LIMIT_MS);
}

/** The first day that has sets. */
export const DAILY_MIX_START = '2026-12-27';

const DAY_MS = 86_400_000;

/** The sets change at midnight where the player is, so a day starts when it does in UTC+14. */
const EARLIEST_ZONE_MS = 14 * 60 * 60 * 1000;

/** Whether a day (YYYY-MM-DD) has sets that can be played: from the first day to today, anywhere on Earth. */
export function isDailyMixDate(date: string, now: Date): boolean {
    return (
        !Number.isNaN(Date.parse(date)) &&
        date >= DAILY_MIX_START &&
        date <= new Date(now.getTime() + EARLIEST_ZONE_MS).toISOString().slice(0, 10)
    );
}

/** Returns a day as YYYY-MM-DD in the player's own time zone. */
export function localDate(date: Date): string {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map((n) => String(n).padStart(2, '0'))
        .join('-');
}

/** Returns the moment a day (YYYY-MM-DD) ends for the player. */
export function endOfLocalDay(day: string): Date {
    const [year, month, date] = day.split('-').map(Number);
    return new Date(year, month - 1, date + 1);
}

/** Returns the days with sets, newest first, ending with the given day. */
export function dailyMixDates(today: string): string[] {
    const last = Date.parse(today);
    const count = Math.floor((last - Date.parse(DAILY_MIX_START)) / DAY_MS) + 1;
    return Array.from({ length: Math.max(0, count) }, (_, i) =>
        new Date(last - i * DAY_MS).toISOString().slice(0, 10),
    );
}

/** Whether a time zone is one that dates can be worked out in. */
export function isTimezone(timezone: string): boolean {
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: timezone });
        return true;
    } catch {
        return false;
    }
}

/** Verifies a request for one set. */
export const getDailyMixSetSchema = z.object({
    date: z.iso.date(),
    level: z.enum(DAILY_MIX_LEVELS),
});
export type GetDailyMixSetRequest = z.infer<typeof getDailyMixSetSchema>;

/** Verifies an answer: one move, given once. */
export const answerDailyMixSchema = getDailyMixSetSchema.extend({
    /** The number of the puzzle in the set, from 0. Puzzles are answered in order. */
    index: z
        .number()
        .int()
        .min(0)
        .max(DAILY_MIX_SIZE - 1),
    /** The move played, e.g. e2e4 or e7e8q. Empty if the time ran out. */
    move: z.string().regex(/^([a-h][1-8][a-h][1-8][qrbn]?)?$/),
    /** How long the player looked at the puzzle, in milliseconds. */
    ms: z.number().int().min(0).max(DAY_MS),
    /** The player's time zone, e.g. Europe/Oslo. A day of the streak ends at midnight there. */
    timezone: z.string().max(64).refine(isTimezone).optional().catch(undefined),
    /**
     * The secret id the member had as a visitor, if they played the set before they signed in. The
     * visitor's result makes way for the member's.
     */
    visitorId: z.uuid().optional().catch(undefined),
});
export type AnswerDailyMixRequest = z.infer<typeof answerDailyMixSchema>;

/**
 * Verifies the moves so far of someone who is not signed in. They are judged, and saved once the
 * set is finished and the visitor has a name for the leaderboard.
 */
export const checkDailyMixSchema = getDailyMixSetSchema.extend({
    answers: z.array(answerDailyMixSchema.pick({ move: true, ms: true })).max(DAILY_MIX_SIZE),
    timezone: answerDailyMixSchema.shape.timezone,
    /** Who the visitor is. Without a proper name, they can play but are not listed. */
    visitor: z
        .object({
            /** Made by the visitor's device, and only known to it. */
            id: z.uuid(),
            name: visitorNameSchema,
        })
        .optional()
        .catch(undefined),
});
export type CheckDailyMixRequest = z.infer<typeof checkDailyMixSchema>;

/** Verifies a request for the leaderboard of a day. */
export const getDailyMixLeaderboardSchema = getDailyMixSetSchema.pick({ date: true });
export type GetDailyMixLeaderboardRequest = z.infer<typeof getDailyMixLeaderboardSchema>;

/** A puzzle as shown while playing. */
export interface DailyMixPuzzle {
    /** The position to find a move in. */
    fen: string;
    /** The opponent's move that led to it. */
    last: string;
}

/** What a puzzle was about, shown once the set is finished. */
export interface DailyMixSolution {
    /** The id of the puzzle. For a tactical one, it is the id on Lichess. */
    id?: string;
    kind: DailyMixKind;
    /** The best move and how the game could go on. */
    moves: string[];
    /** Dojo cohort rating. It follows how members do on the puzzle. */
    rating: number;
    theme: string;
    /** The game it comes from, if known. */
    game?: string;
    /** How that game went on, if known. */
    played?: DailyMixPlayed;
}

/** How the game that a puzzle comes from went on. */
export interface DailyMixPlayed {
    /** The players, the place and the year, e.g. "Fischer – Spassky, Reykjavik 1972". */
    game: string;
    /** How many moves of the solution were played. */
    after: number;
    /** The move played then in place of the solution's. Empty if the game or the solution ended. */
    move?: string;
}

/** An answer of the member. */
export interface DailyMixAnswer {
    /** The move played. Empty if the time ran out. */
    move: string;
    correct: boolean;
    ms: number;
}

/** The points for a right answer. */
const POINTS_CORRECT = 100;
/** The most points a fast right answer adds. A perfect set is worth just under 1000 in all. */
const POINTS_SPEED = 25;
/** How long the speed bonus of each level takes to run out. */
const SPEED_MS: Record<DailyMixLevel, number> = { easy: 30_000, medium: 60_000, hard: 120_000 };

/** The points for an answer: none if it is wrong, else 100 and a bonus that shrinks with time. */
export function dailyMixPoints(
    { correct, ms }: Pick<DailyMixAnswer, 'correct' | 'ms'>,
    level: DailyMixLevel,
): number {
    if (!correct) return 0;
    return POINTS_CORRECT + Math.round(POINTS_SPEED * Math.max(0, 1 - ms / SPEED_MS[level]));
}

/** How someone did on a set. */
export interface DailyMixScorecard {
    /** Right or wrong, puzzle by puzzle. */
    marks: boolean[];
    correct: number;
    ms: number;
    /** The score, with the speed bonus. */
    points: number;
}

/** Adds up the answers to a set. */
export function dailyMixScorecard(
    answers: DailyMixAnswer[],
    level: DailyMixLevel,
): DailyMixScorecard {
    return {
        marks: answers.map((a) => a.correct),
        correct: answers.filter((a) => a.correct).length,
        ms: answers.reduce((total, a) => total + a.ms, 0),
        points: answers.reduce((total, a) => total + dailyMixPoints(a, level), 0),
    };
}

/** What FIDE adds to the average rating for a perfect score, and takes off for a zero. */
const PERFECT_DP = 800;

/**
 * The performance rating for solving some of the given puzzles, as FIDE works it out for a
 * tournament: the average rating of the puzzles, and more or less by the share solved.
 * @param ratings The rating of every puzzle, solved or not.
 */
export function dailyMixPerformance(ratings: number[], correct: number): number {
    const average = ratings.reduce((total, r) => total + r, 0) / ratings.length;
    // The table stops at 400 for these, which would put a perfect score below a nearly perfect one.
    if (correct === ratings.length) return Math.round(average + PERFECT_DP);
    if (correct === 0) return Math.round(average - PERFECT_DP);
    return Math.round(average + fideDpTable[Math.round((correct / ratings.length) * 100)]);
}

/** Someone in a list of results. */
export interface DailyMixMember {
    username: string;
    displayName: string;
    /** Empty for visitors. */
    cohort: string;
    /** Whether they played without an account. */
    visitor?: boolean;
}

/** How a member did on a set. */
export type DailyMixResult = DailyMixMember &
    DailyMixScorecard & {
        /** The performance rating, which the results are ranked by. If two are the same, by time. */
        rating: number;
    };

/** How a member did on a set, on a whole day, or on everything so far. */
export interface DailyMixLeader extends DailyMixMember {
    /** The performance rating, which the leaderboard is ranked by. If two are the same, by time. */
    rating: number;
    points: number;
    correct: number;
    /** How many puzzles there were. */
    total: number;
    ms: number;
    /**
     * The day it was finished where the member was (YYYY-MM-DD), or the exact time (ISO) if their
     * time zone is not known.
     */
    finished?: string;
}

/** The leaderboards of a day, best first. */
export interface DailyMixLeaderboard {
    /** Everyone who finished all three sets. */
    leaders: DailyMixLeader[];
    /** Everyone who finished each set. */
    sets: Record<DailyMixLevel, DailyMixLeader[]>;
}

/** How many sets someone has to finish to be on the lifetime leaderboard: a day's worth. */
export const LIFETIME_MIN_SETS = DAILY_MIX_LEVELS.length;

/** The lifetime leaderboard: everyone with enough sets, by the average of their ratings. */
export interface DailyMixLifetimeLeaderboard {
    leaders: DailyMixLeader[];
}

/** A set as the member may see it. */
export interface DailyMixSet extends GetDailyMixSetRequest {
    puzzles: DailyMixPuzzle[];
    /** The member's answers so far. */
    answers: DailyMixAnswer[];
    /** Only once the member has finished the set. */
    review?: {
        /** The member's performance rating. */
        rating: number;
        solutions: DailyMixSolution[];
        /** The username that a visitor has in the results. */
        visitor?: string;
        /** Everyone who finished the set, best first. */
        results: DailyMixResult[];
    };
}

/** How many puzzles of a kind were right. */
export interface DailyMixScore {
    correct: number;
    total: number;
}

/** One set in the member's own record. */
export interface DailyMixRecord extends GetDailyMixSetRequest {
    /** How many puzzles are answered. */
    answered: number;
    correct: number;
    ms: number;
}

/** Everything the member has done in Daily Mix. */
export interface DailyMixHistory {
    sets: DailyMixRecord[];
    /** The days that count for the streak, oldest first. */
    streakDays: string[];
    /** Lifetime scores and performance ratings over the finished sets. */
    lifetime: Record<DailyMixKind, DailyMixScore & { rating?: number }> & {
        sets: number;
        ms: number;
    };
}

/** The id of the task on a member's training plan that Daily Mix logs its time to. */
export const DAILY_MIX_TASK_ID = 'dojo-daily-mix';
