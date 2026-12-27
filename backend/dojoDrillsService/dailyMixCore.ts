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
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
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
    date: string;
    level: DailyMixLevel;
    answers: StoredAnswer[];
}

/** id, position, the opponent's last move, best line, rating, theme, game. Made by daily-mix-pool. */
type PoolRow = [string, string, string, string, number, string, string?];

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
    const players = entries.filter(isFinished).flatMap(({ cohort, answers }) => {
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

/** Best performance first. If two are the same, the faster one. */
const byRating = (a: { rating: number; ms: number }, b: { rating: number; ms: number }) =>
    b.rating - a.rating || a.ms - b.ms;

const ratingsOf = (puzzles: Pick<StoredPuzzle, 'rating'>[]) => puzzles.map((p) => p.rating);

/**
 * Lists everyone who finished a set, best first.
 * @param puzzles The puzzles with their ratings from calibrate.
 */
export function rank(
    entries: StoredEntry[],
    puzzles: Pick<StoredPuzzle, 'rating'>[],
): DailyMixResult[] {
    return entries
        .filter(isFinished)
        .map(({ username, displayName, cohort, answers, level }) => {
            const card = dailyMixScorecard(answers, level);
            const rating = dailyMixPerformance(ratingsOf(puzzles), card.correct);
            return { username, displayName, cohort, ...card, rating };
        })
        .sort(byRating);
}

/**
 * Builds the leaderboards of a day: one for each set, and one for those who finished all three,
 * over all their puzzles.
 * @param entries All entries of the day.
 */
export function buildLeaderboards(entries: StoredEntry[], sets: StoredSets): DailyMixLeaderboard {
    const entriesOf = (level: DailyMixLevel) => entries.filter((e) => e.level === level);
    const rated = {
        easy: calibrate(sets.easy, entriesOf('easy')),
        medium: calibrate(sets.medium, entriesOf('medium')),
        hard: calibrate(sets.hard, entriesOf('hard')),
    };
    const board = (level: DailyMixLevel): DailyMixLeader[] =>
        rank(entriesOf(level), rated[level]).map(({ marks, ...result }) => ({
            ...result,
            total: marks.length,
        }));
    const boards = { easy: board('easy'), medium: board('medium'), hard: board('hard') };

    const ratings = ratingsOf(DAILY_MIX_LEVELS.flatMap((level) => rated[level]));
    const leaders = boards.easy.flatMap((easy) => {
        const others = [boards.medium, boards.hard].flatMap((list) =>
            list.filter((l) => l.username === easy.username),
        );
        if (others.length < 2) return [];
        const all = [easy, ...others];
        const correct = sum(all.map((l) => l.correct));
        return {
            ...easy,
            rating: dailyMixPerformance(ratings, correct),
            points: sum(all.map((l) => l.points)),
            correct,
            total: sum(all.map((l) => l.total)),
            ms: sum(all.map((l) => l.ms)),
        };
    });
    return { leaders: leaders.sort(byRating), sets: boards };
}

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
): DailyMixSet {
    const set: DailyMixSet = {
        date,
        level,
        puzzles: puzzles.map(({ fen, last }) => ({ fen, last })),
        answers: (mine?.answers ?? []).map(({ move, correct, ms }) => ({ move, correct, ms })),
    };
    if (mine && isFinished(mine)) {
        const saved = 'username' in mine ? mine : undefined;
        // The list of everyone can be a moment behind, so the member's own entry is put in fresh.
        const entries = [
            ...everyone.filter((e) => e.username !== saved?.username),
            ...(saved ? [saved] : []),
        ];
        const rated = calibrate(puzzles, entries);
        set.review = {
            solutions: rated.map(({ id, kind, moves, rating, theme, game }) => ({
                id,
                kind,
                moves,
                rating,
                theme,
                ...(game && { game }),
            })),
            results: rank(entries, rated),
        };
    }
    return set;
}

/** Adds up a member's entries. Unfinished sets do not count toward the lifetime scores. */
export function buildHistory(entries: StoredEntry[]): DailyMixHistory {
    const answers = entries.filter(isFinished).flatMap((e) => e.answers);
    const score = (kind: DailyMixKind) => {
        const list = answers.filter((a) => a.kind === kind);
        return { correct: correctOf(list), total: list.length };
    };
    return {
        sets: entries.map(({ date, level, answers }) => ({
            date,
            level,
            answered: answers.length,
            correct: correctOf(answers),
            ms: sum(answers.map((a) => a.ms)),
        })),
        lifetime: {
            tactical: score('tactical'),
            positional: score('positional'),
            sets: entries.filter(isFinished).length,
            ms: sum(answers.map((a) => a.ms)),
        },
    };
}
