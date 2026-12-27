import { Chess } from '@jackstenglein/chess';
import {
    DAILY_MIX_KINDS,
    DAILY_MIX_LEVELS,
    DAILY_MIX_SIZE,
    DailyMixAnswer,
    DailyMixHistory,
    DailyMixKind,
    DailyMixLevel,
    DailyMixPuzzle,
    DailyMixResult,
    DailyMixSet,
    DailyMixSolution,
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
 * Judges a move. The best move is right, and so is any other checkmate.
 * @returns Whether it is right, or null if it is not a legal move.
 */
export function judge(puzzle: StoredPuzzle, uci: string): boolean | null {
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
const isFinished = (entry: StoredEntry) => entry.answers.length >= DAILY_MIX_SIZE;

/** Lists everyone who finished a set: most right first, then the fastest. */
export function rank(entries: StoredEntry[]): DailyMixResult[] {
    return entries
        .filter(isFinished)
        .map(({ username, displayName, cohort, answers }) => ({
            username,
            displayName,
            cohort,
            marks: answers.map((a) => a.correct),
            correct: correctOf(answers),
            ms: sum(answers.map((a) => a.ms)),
        }))
        .sort((a, b) => b.correct - a.correct || a.ms - b.ms);
}

/**
 * Builds a set as the member may see it. What the puzzles are about and how others did is
 * left out until the member has finished it.
 * @param everyone All entries of the set. Only needed once the member has finished.
 */
export function viewSet(
    { date, level }: Pick<StoredEntry, 'date' | 'level'>,
    puzzles: StoredPuzzle[],
    mine: StoredEntry | undefined,
    everyone: StoredEntry[] = [],
): DailyMixSet {
    const set: DailyMixSet = {
        date,
        level,
        puzzles: puzzles.map(({ fen, last }) => ({ fen, last })),
        answers: (mine?.answers ?? []).map(({ move, correct, ms }) => ({ move, correct, ms })),
    };
    if (mine && isFinished(mine)) {
        set.review = {
            solutions: puzzles.map(({ kind, moves, rating, theme, game }) => ({
                kind,
                moves,
                rating,
                theme,
                ...(game && { game }),
            })),
            // The list of everyone can be a moment behind, so the member's own entry is put in fresh.
            results: rank([...everyone.filter((e) => e.username !== mine.username), mine]),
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
