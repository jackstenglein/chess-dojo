import { Chess } from '@jackstenglein/chess';
import {
    DAILY_MIX_KINDS,
    DAILY_MIX_LEVELS,
    DAILY_MIX_SIZE,
    DailyMixAnswer,
    DailyMixHistory,
    DailyMixKind,
    DailyMixLeader,
    DailyMixLeaderboard,
    DailyMixLevel,
    dailyMixPerformance,
    DailyMixPuzzle,
    DailyMixResult,
    dailyMixScorecard,
    DailyMixSet,
    DailyMixSolution,
    dailyMixTimeLeft,
    LIFETIME_MIN_SETS,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import {
    dailyMixStreakDays,
    dateInTimezone,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMixStreak';
import games from './dailyMixGames.json';
import pool from './dailyMixPool.json';

/** A puzzle of a set, as saved. */
export type StoredPuzzle = DailyMixPuzzle & DailyMixSolution & { id: string };

/** The three sets of a day, as saved. */
export type StoredSets = Record<DailyMixLevel, StoredPuzzle[]>;

/** An answer, as saved. The kind is saved with it, so lifetime scores need no other read. */
export type StoredAnswer = DailyMixAnswer & { kind: DailyMixKind };

/** What one member did on one set, as saved. */
export interface StoredEntry {
    username: string;
    displayName: string;
    cohort: string;
    /** Whether it is from someone without an account. */
    visitor?: boolean;
    date: string;
    level: DailyMixLevel;
    answers: StoredAnswer[];
    /** When the last answer was saved, by the server's clock. */
    updatedAt?: string;
    /** When the set was finished, by the server's clock. The first entries only have updatedAt. */
    finishedAt?: string;
    /** The member's time zone when the set was finished, if it was sent. */
    timezone?: string;
    /** What the tactical and the positional half were worth, once that no longer changes. */
    kindRatings?: KindRatings;
}

export type KindRatings = Record<DailyMixKind, number>;

/** id, position, the opponent's last move, best line, rating, theme, game. Made by daily-mix-pool. */
type PoolRow = [string, string, string, string, number, string, string?];

/** The game, how many moves of the solution it followed, and the move played instead. Made by daily-mix-games. */
type GameRow = [string, number, string?];

/** Returns how the game of a puzzle went on, if it is known. */
export function playedIn({ id, moves }: Pick<StoredPuzzle, 'id' | 'moves'>) {
    const row = (games as unknown as Partial<Record<string, GameRow>>)[id];
    if (!row || row[1] > moves.length) return undefined;
    const [game, after, move] = row;
    return { game, after, ...(move && { move }) };
}

/** Returns the list in random order. */
function shuffle<T>(list: T[], random: () => number): T[] {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/**
 * Draws the three sets of a day by chance: half tactical, half positional, in random order.
 * @param used The ids of the puzzles in other days' sets. They only come back when no new ones are left.
 */
export function drawSets(used: Set<string>, random = Math.random): StoredSets {
    const draw = (level: DailyMixLevel) =>
        shuffle(
            DAILY_MIX_KINDS.flatMap((kind) => {
                const rows = shuffle(pool[level][kind] as unknown as PoolRow[], random);
                return [
                    ...rows.filter((r) => !used.has(r[0])),
                    ...rows.filter((r) => used.has(r[0])),
                ]
                    .slice(0, DAILY_MIX_SIZE / 2)
                    .map(([id, fen, last, moves, rating, theme, game]) => ({
                        id,
                        fen,
                        last,
                        kind,
                        moves: moves.split(' '),
                        rating,
                        theme,
                        ...(game && { game }),
                    }));
            }),
            random,
        );
    return Object.fromEntries(DAILY_MIX_LEVELS.map((l) => [l, draw(l)])) as StoredSets;
}

/**
 * Judges a move. The best move is right, and so is any other checkmate. No move is wrong.
 * @returns Whether it is right, or null if it is not a legal move.
 */
export function judge(puzzle: StoredPuzzle, uci: string): boolean | null {
    if (!uci) return false;
    const chess = new Chess({ fen: puzzle.fen });
    const move = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci[4],
    } as Parameters<Chess['move']>[0]);
    if (!move) return null;
    return uci === puzzle.moves[0] || chess.isCheckmate();
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const correctOf = (answers: DailyMixAnswer[]) => answers.filter((a) => a.correct).length;
const isFinished = (entry: Pick<StoredEntry, 'answers'>) => entry.answers.length >= DAILY_MIX_SIZE;
/** Whether an entry has an answer to all of the puzzles, which can be only half of a set. */
const answersAll = (puzzles: unknown[]) => (entry: Pick<StoredEntry, 'answers'>) =>
    entry.answers.length >= puzzles.length;

/**
 * Keeps a set on its clock. The answer that runs out of time is cut to the time that was left, and
 * the puzzles after it are filled in as wrong. An answer without a move also means the time is up.
 */
export function applyLimit(answers: StoredAnswer[], puzzles: StoredPuzzle[]): StoredAnswer[] {
    const out: StoredAnswer[] = [];
    for (const answer of answers) {
        const left = dailyMixTimeLeft(out);
        out.push({ ...answer, ms: Math.min(answer.ms, left) });
        if (answer.ms < left && answer.move) continue;
        const rest = puzzles.slice(out.length);
        return [...out, ...rest.map(({ kind }) => ({ move: '', correct: false, ms: 0, kind }))];
    }
    return out;
}

/** How many members' answers the rating a puzzle starts with is worth. */
const START_WEIGHT = 8;

/** The middle of a Dojo cohort such as 1500-1600 or 2400+. Undefined if there is none. */
function cohortRating(cohort: string): number | undefined {
    const [low, high] = (cohort.match(/\d+/g) ?? []).map(Number);
    if (low === undefined) return undefined;
    return high === undefined ? low + 50 : (low + high) / 2;
}

/**
 * Rates the puzzles of a set by how members did on them. A puzzle keeps the rating it starts with
 * until members have tried it, and moves further from it the more of them there are. As in a
 * tournament, one that members solve less than their Dojo ratings promise is rated higher.
 * @param entries All entries of the set. Unfinished ones do not count.
 */
export function calibrate<T extends Pick<StoredPuzzle, 'rating'>>(
    puzzles: T[],
    entries: Pick<StoredEntry, 'cohort' | 'answers'>[],
): T[] {
    const expected = (player: number, puzzle: number) =>
        1 / (1 + Math.pow(10, (puzzle - player) / 400));
    const players = entries.filter(answersAll(puzzles)).flatMap(({ cohort, answers }) => {
        const rating = cohortRating(cohort);
        return rating === undefined ? [] : [{ rating, answers }];
    });
    return puzzles.map((puzzle, i) => {
        // Running out of time says nothing about a puzzle.
        const tries = players.filter((p) => p.answers[i].move);
        const solved = tries.filter((p) => p.answers[i].correct).length;
        // The rating at which members solve as many as they did. It is found by halving the range.
        let [low, high] = [0, 3500];
        while (high - low > 0.1) {
            const rating = (low + high) / 2;
            const promised =
                sum(tries.map((p) => expected(p.rating, rating))) +
                START_WEIGHT * (expected(puzzle.rating, rating) - 0.5);
            if (promised > solved) low = rating;
            else high = rating;
        }
        return { ...puzzle, rating: Math.round((low + high) / 2) };
    });
}

/** The time a set is thought to take until members have shown how long it does. */
const START_MS: Record<DailyMixLevel, number> = {
    easy: 4 * 60_000,
    medium: 6 * 60_000,
    hard: 8 * 60_000,
};
/** How many members with a result the first guess of what it is worth counts for. */
const RESULT_WEIGHT = 4;
/** How close two scores are to say something about each other, in rating points. */
const RESULT_SPREAD = 150;
/** A better score is always worth more, if only by this share of how much better it is. */
const LEAST_SLOPE = 0.25;
/** The least that one more right answer is worth. Below 25, ratings of two scores could meet. */
const LEAST_STEP = 40;
/**
 * How far speed can move a rating toward that of the next score. It is less than half, so that the
 * slowest set with one more right answer is still worth more than the fastest without it.
 */
const SPEED_SHARE = 0.45;
/** What there is above a perfect score for speed to move toward, in rating points. */
const ABOVE_PERFECT = 1200;

type Result = Pick<StoredEntry, 'answers'>;

/**
 * Finds out what results on a set are worth. The score decides, and the time only tells results
 * with the same score apart. What a score is worth starts with the ratings of the puzzles, and
 * moves toward the Dojo ratings of the members with scores like it: if many 2300s get 5 of 8,
 * then 5 of 8 is worth about 2300.
 * @param puzzles The puzzles with their ratings from calibrate.
 * @param entries All entries of the set. Unfinished ones do not count.
 * @returns A function that gives the performance rating of a finished set.
 */
export function performanceScale(
    puzzles: Pick<StoredPuzzle, 'rating'>[],
    entries: Pick<StoredEntry, 'cohort' | 'answers'>[],
    level: DailyMixLevel,
): (result: Result) => number {
    const finished = entries.filter(answersAll(puzzles));
    const startMs = (START_MS[level] * puzzles.length) / DAILY_MIX_SIZE;
    const logTime = ({ answers }: Result) =>
        Math.log2(Math.max(1000, sum(answers.map((a) => a.ms))));
    const typical =
        (START_WEIGHT * Math.log2(startMs) + sum(finished.map(logTime))) /
        (START_WEIGHT + finished.length);

    const ratings = puzzles.map((p) => p.rating);
    const guesses = Array.from({ length: puzzles.length + 1 }, (_, correct) =>
        dailyMixPerformance(ratings, correct),
    );
    const members = finished.flatMap(({ cohort, answers }) => {
        const rating = cohortRating(cohort);
        return rating === undefined ? [] : [{ rating, guess: guesses[correctOf(answers)] }];
    });
    const learned = (guess: number) => {
        const near = members.map((m) => ({
            off: m.rating - m.guess,
            weight: Math.exp(-(((m.guess - guess) / RESULT_SPREAD) ** 2) / 2),
        }));
        const off = sum(near.map((n) => n.weight * n.off));
        return guess + off / (RESULT_WEIGHT + sum(near.map((n) => n.weight)));
    };
    // What each score is worth, from none right to all. Strong members with weak scores must not
    // make those worth more than better ones, so it goes up with every step.
    const worth: number[] = [];
    guesses.forEach((guess, correct) => {
        const step = Math.max(LEAST_STEP, LEAST_SLOPE * (guess - guesses[correct - 1]));
        worth.push(correct ? Math.max(learned(guess), worth[correct - 1] + step) : learned(guess));
    });
    return (result) => {
        const correct = correctOf(result.answers);
        const at = worth[correct];
        // Quick guesses that are all wrong gain nothing.
        if (!correct) return Math.round(at);
        // From 1 for an instant to -1 for ages. It is 0 for the usual time.
        const speed = Math.tanh((typical - logTime(result)) / 2);
        const next = speed > 0 ? (worth[correct + 1] ?? at + ABOVE_PERFECT) : worth[correct - 1];
        return Math.round(at + SPEED_SHARE * Math.abs(speed) * (next - at));
    };
}

/** Best performance first. If two are the same, the faster one. */
const byRating = (a: { rating: number; ms: number }, b: { rating: number; ms: number }) =>
    b.rating - a.rating || a.ms - b.ms;

/**
 * Lists everyone who finished a set, best first.
 * @param rate What a result is worth, from performanceScale.
 */
export function rank(entries: StoredEntry[], rate: (result: Result) => number): DailyMixResult[] {
    return entries
        .filter(isFinished)
        .map(({ username, displayName, cohort, visitor, answers, level }) => ({
            username,
            displayName,
            cohort,
            ...(visitor && { visitor }),
            ...dailyMixScorecard(answers, level),
            rating: rate({ answers }),
        }))
        .sort(byRating);
}

/** When a finished set was finished, by the server's clock. */
const finishTime = (entry: StoredEntry) => entry.finishedAt ?? entry.updatedAt;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** How long after its start in UTC a day begins to be over everywhere on Earth: at noon. */
const LAST_ZONE_MS = 12 * HOUR_MS;

/**
 * Returns when the ratings of a day were last updated: at the full hour while it is that day
 * anywhere on Earth, and from then on once a day.
 */
export function ratingsUpdatedAt(date: string, now: Date): Date {
    const time = now.getTime();
    const over = Date.parse(date) + DAY_MS + LAST_ZONE_MS;
    if (time < over) return new Date(time - (time % HOUR_MS));
    return new Date(time - ((time - LAST_ZONE_MS) % DAY_MS));
}

/**
 * Returns the entries that ratings go by: those of members, finished before the last update. So a
 * rating does not move with every member who finishes. Those who finished since, and visitors, are
 * rated by the others.
 */
function countedEntries(entries: StoredEntry[], now: Date): StoredEntry[] {
    return entries.filter((entry) => {
        if (entry.visitor) return false;
        const time = finishTime(entry);
        return !time || new Date(time) < ratingsUpdatedAt(entry.date, now);
    });
}

/** Returns when the last of a member's finished sets was finished, as leaderboards show it. */
function lastFinished(entries: StoredEntry[]): string | undefined {
    const last = [...entries]
        .sort((a, b) => (finishTime(a) ?? '').localeCompare(finishTime(b) ?? ''))
        .at(-1);
    const time = last && finishTime(last);
    return time && last.timezone ? dateInTimezone(new Date(time), last.timezone) : time;
}

/**
 * Builds the leaderboards of a day: one for each set, and one for those who finished all three,
 * by the average of their performance ratings.
 * @param entries All entries of the day.
 */
export function buildLeaderboards(
    entries: StoredEntry[],
    sets: StoredSets,
    now = new Date(),
): DailyMixLeaderboard {
    const board = (level: DailyMixLevel): DailyMixLeader[] => {
        const list = entries.filter((e) => e.level === level);
        const counted = countedEntries(list, now);
        const rate = performanceScale(calibrate(sets[level], counted), counted, level);
        return rank(list, rate).map(({ marks, ...result }) => ({
            ...result,
            total: marks.length,
            finished: lastFinished(list.filter((e) => e.username === result.username)),
        }));
    };
    const boards = { easy: board('easy'), medium: board('medium'), hard: board('hard') };

    const leaders = boards.easy.flatMap((easy) => {
        const others = [boards.medium, boards.hard].flatMap((list) =>
            list.filter((l) => l.username === easy.username),
        );
        if (others.length < 2) return [];
        const all = [easy, ...others];
        return {
            ...easy,
            rating: Math.round(sum(all.map((l) => l.rating)) / all.length),
            points: sum(all.map((l) => l.points)),
            correct: sum(all.map((l) => l.correct)),
            total: sum(all.map((l) => l.total)),
            ms: sum(all.map((l) => l.ms)),
            finished: lastFinished(entries.filter((e) => e.username === easy.username)),
        };
    });
    return { leaders: leaders.sort(byRating), sets: boards };
}

/** What the lifetime leaderboard needs of the sets of a day. */
export type DayResults = Pick<
    DailyMixLeader,
    'username' | 'displayName' | 'cohort' | 'visitor' | 'rating' | 'points' | 'correct' | 'ms'
>[];

/** Returns every finished set of a day, as short as it can be saved. */
export function dayResults({ sets }: DailyMixLeaderboard): DayResults {
    return DAILY_MIX_LEVELS.flatMap((level) =>
        sets[level].map(({ total, finished, ...result }) => result),
    );
}

/**
 * Adds up all days: the rating is the average of a player's sets, so it does not matter how many
 * there are, but it takes a few to be listed.
 * @param days The results of the days, oldest first. Players go by their latest name.
 */
export function buildLifetime(days: DayResults[]): DailyMixLeader[] {
    const players = new Map<string, DayResults>();
    for (const result of days.flat()) {
        const results = players.get(result.username);
        if (results) results.push(result);
        else players.set(result.username, [result]);
    }
    return [...players.values()]
        .filter((results) => results.length >= LIFETIME_MIN_SETS)
        .map((results) => ({
            ...results[results.length - 1],
            rating: Math.round(sum(results.map((r) => r.rating)) / results.length),
            points: sum(results.map((r) => r.points)),
            correct: sum(results.map((r) => r.correct)),
            total: results.length * DAILY_MIX_SIZE,
            ms: sum(results.map((r) => r.ms)),
        }))
        .sort(byRating);
}

/** The list of everyone can be a moment behind, so the member's own entry is put in fresh. */
const withMine = (mine: StoredEntry, everyone: StoredEntry[]) => [
    ...everyone.filter((e) => e.username !== mine.username),
    mine,
];

/**
 * Builds a set as the player may see it. What the puzzles are about and how others did is
 * left out until the player has finished it.
 * @param mine The player's answers. Without a username, they are not listed in the results.
 * @param everyone All entries of the set. Only needed once the player has finished.
 */
export function viewSet(
    { date, level }: Pick<StoredEntry, 'date' | 'level'>,
    puzzles: StoredPuzzle[],
    mine: StoredEntry | Pick<StoredEntry, 'answers'> | undefined,
    everyone: StoredEntry[] = [],
    now = new Date(),
): DailyMixSet {
    const set: DailyMixSet = {
        date,
        level,
        puzzles: puzzles.map(({ fen, last }) => ({ fen, last })),
        answers: (mine?.answers ?? []).map(({ move, correct, ms }) => ({ move, correct, ms })),
    };
    if (mine && isFinished(mine)) {
        const saved = 'username' in mine ? mine : undefined;
        const entries = saved ? withMine(saved, everyone) : everyone;
        const counted = countedEntries(entries, now);
        const rated = calibrate(puzzles, counted);
        const rate = performanceScale(rated, counted, level);
        set.review = {
            rating: rate(mine),
            solutions: rated.map(({ id, kind, moves, rating, theme, game }) => {
                const played = playedIn({ id, moves });
                return {
                    id,
                    kind,
                    moves,
                    rating,
                    theme,
                    ...(game && { game }),
                    ...(played && { played }),
                };
            }),
            ...(saved?.visitor && { visitor: saved.username }),
            results: rank(entries, rate),
        };
    }
    return set;
}

/**
 * Rates the tactical and the positional half of a finished set, each as the leaderboard rates a
 * whole one: by how members did on just those puzzles.
 * @param everyone All entries of the set.
 */
export function rateKinds(
    mine: StoredEntry,
    puzzles: StoredPuzzle[],
    everyone: StoredEntry[],
    now = new Date(),
): KindRatings {
    const rate = (kind: DailyMixKind) => {
        const half = puzzles.filter((p) => p.kind === kind);
        const halfOf = (entry: StoredEntry) => ({
            ...entry,
            answers: entry.answers.filter((_, i) => puzzles[i].kind === kind),
        });
        const entries = countedEntries(withMine(mine, everyone), now)
            .filter(isFinished)
            .map(halfOf);
        return performanceScale(calibrate(half, entries), entries, mine.level)(halfOf(mine));
    };
    return { tactical: rate('tactical'), positional: rate('positional') };
}

/**
 * Adds up a member's entries. Unfinished sets do not count toward the lifetime scores.
 * @param ratings What the halves of the finished sets were worth. The lifetime ratings are their
 * averages, as the rating of a day is the average of its sets.
 */
export function buildHistory(entries: StoredEntry[], ratings: KindRatings[] = []): DailyMixHistory {
    const answers = entries.filter(isFinished).flatMap((e) => e.answers);
    const score = (kind: DailyMixKind) => {
        const list = answers.filter((a) => a.kind === kind);
        return {
            correct: correctOf(list),
            total: list.length,
            ...(ratings.length && {
                rating: Math.round(sum(ratings.map((r) => r[kind])) / ratings.length),
            }),
        };
    };
    return {
        sets: entries.map(({ date, level, answers }) => ({
            date,
            level,
            answered: answers.length,
            correct: correctOf(answers),
            ms: sum(answers.map((a) => a.ms)),
        })),
        streakDays: dailyMixStreakDays(
            entries.filter(isFinished).flatMap((entry) => {
                const finishedAt = finishTime(entry);
                return finishedAt ? { ...entry, finishedAt } : [];
            }),
        ),
        lifetime: {
            tactical: score('tactical'),
            positional: score('positional'),
            sets: entries.filter(isFinished).length,
            ms: sum(answers.map((a) => a.ms)),
        },
    };
}
