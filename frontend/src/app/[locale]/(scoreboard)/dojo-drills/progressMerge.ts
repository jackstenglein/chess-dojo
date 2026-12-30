import { DojoDrillsProgressPart } from '@jackstenglein/chess-dojo-common/src/dojoDrills/progress';

/** The saved values of a part, by name. */
export type Values = Record<string, unknown>;

type Obj = Record<string, unknown>;
type Row = Record<string, number | boolean | undefined>;

/**
 * Joins a value of the account with the one in this browser. `base` is what this browser had
 * when the two last agreed, as `toBase` keeps it.
 */
interface Rule {
    merge: (account: unknown, here: unknown, base: unknown) => unknown;
    /** What to remember of the value here once it has been saved. Nothing by default. */
    toBase?: (here: unknown) => unknown;
}

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const obj = (v: unknown): Obj => (isObj(v) ? v : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? (v as unknown[]) : []);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const isEmpty = (v: unknown) =>
    v === undefined || v === null || (typeof v === 'object' && Object.keys(v).length === 0);

/** Joins two objects with `pick` where both have a value. */
function join(a: unknown, b: unknown, pick: (a: Row, b: Row) => unknown): Obj {
    const [A, B] = [obj(a), obj(b)];
    const both = Object.keys(B).map((k) => [k, k in A ? pick(A[k] as Row, B[k] as Row) : B[k]]);
    return { ...A, ...(Object.fromEntries(both) as Obj) };
}

/** Joins two lists by the key of their entries, in order, and keeps the last `max`. */
function union(
    a: unknown,
    b: unknown,
    key: (x: never) => string | number,
    order: (x: never) => number,
    max: number,
    better: (a: never, b: never) => boolean = () => false,
) {
    const all = new Map<string | number, unknown>();
    for (const x of [...list(a), ...list(b)]) {
        const k = key(x as never);
        if (!all.has(k) || better(x as never, all.get(k) as never)) all.set(k, x);
    }
    return [...all.values()].sort((x, y) => order(x as never) - order(y as never)).slice(-max);
}

/** A setting, or a set left halfway: what was changed here wins, otherwise the account's. */
const latest: Rule = {
    merge: (account, here, base) => {
        if (account === undefined) return here;
        const changed = base === undefined ? !isEmpty(here) : JSON.stringify(here) !== base;
        return changed && here !== undefined ? here : account;
    },
    toBase: (here) => JSON.stringify(here),
};

/** Something seen or done once: 1 anywhere is 1. */
const flag: Rule = { merge: (a, b) => Math.max(num(Number(a)), num(Number(b))) };
const flags: Rule = {
    merge: (a, b) => join(a, b, (x, y) => Math.max(num(Number(x)), num(Number(y)))),
};

/** Adds what was counted here since `base` to the account's count, at any depth. */
function add(account: unknown, here: unknown, base: unknown): unknown {
    if (Array.isArray(account) || Array.isArray(here)) {
        const [A, H, B] = [list(account), list(here), list(base)];
        return Array.from({ length: Math.max(A.length, H.length) }, (_, i) =>
            add(A[i], H[i], B[i]),
        );
    }
    if (isObj(account) || isObj(here)) {
        const [A, H, B] = [obj(account), obj(here), obj(base)];
        const keys = new Set([...Object.keys(A), ...Object.keys(H)]);
        return Object.fromEntries([...keys].map((k) => [k, add(A[k], H[k], B[k])]));
    }
    return num(account) + Math.max(0, num(here) - num(base));
}
const sum: Rule = { merge: add, toBase: (here) => here };

/** The lifetime numbers of Blindfold Puzzles and Opponent's Resource. */
const totals: Rule = {
    merge: (account, here, base) => {
        const [A, H, B] = [obj(account), obj(here), obj(base)];
        const T: Obj = { ...A };
        for (const k of Object.keys(H)) {
            if (['solved', 'clean', 'n', 't', 'b', 'by', 'th'].includes(k)) {
                T[k] = add(A[k], H[k], B[k]);
            } else if (['streak', 'most', 'long', 'pcs', 'top'].includes(k)) {
                T[k] = Math.max(num(A[k]), num(H[k]));
            } else if (k === 'fast') {
                T[k] = Math.min(num(A[k]) || Infinity, num(H[k]) || Infinity);
                if (T[k] === Infinity) T[k] = H[k];
            } else if (k === 'bh') {
                T[k] = union(A[k], H[k], JSON.stringify, (x: number[]) => x[0], 600);
            } else {
                // The flash length and the current run: as they are where the last puzzle was solved.
                const before = B[k] === undefined ? undefined : JSON.stringify(B[k]);
                T[k] = latest.merge(A[k], H[k], before);
            }
        }
        return T;
    },
    toBase: (here) => {
        // The long list is joined by its entries, so it is not needed here.
        const { bh: _, ...rest } = obj(here);
        return rest;
    },
};

/** The best of every set. */
const sets: Rule = {
    merge: (a, b) =>
        join(a, b, (x, y) => ({
            best: Math.max(num(x.best), num(y.best)),
            clean: Math.max(num(x.clean), num(y.clean)),
            cleared: !!x.cleared || !!y.cleared,
            perfect: !!x.perfect || !!y.perfect,
        })),
};
/** Stepping Stone: most right, then fastest. */
const stoneSets: Rule = {
    merge: (a, b) =>
        join(a, b, (x, y) =>
            num(y.c) > num(x.c) || (y.c === x.c && num(y.ms) < num(x.ms)) ? y : x,
        ),
};
/** Deep Visualization, [result, moves, ms] by game: the best result, then the fastest. */
const games: Rule = {
    merge: (a, b) =>
        join(a, b, (x, y) => {
            const [[r, , t], [s, , u]] = [x, y] as unknown as number[][];
            return s > r || (s === r && u < t) ? y : x;
        }),
};

/** The level of Square Color or Piece Vision: the higher one, then the further along. */
const level: Rule = {
    merge: (a, b) => {
        if (!isObj(a) || !isObj(b)) return isObj(b) ? b : a;
        if (a.lv !== b.lv) return num(a.lv) > num(b.lv) ? a : b;
        return num(a.n ?? a.b) > num(b.n ?? b.b) ? a : b;
    },
};

/** The runs or sets played, by when they started. One still being played here has more in it. */
const sessions: Rule = {
    merge: (a, b) =>
        union(
            a,
            b,
            (s: { at: number }) => s.at,
            (s: { at: number }) => s.at,
            1000,
            (s: { r?: unknown[] }, t: { r?: unknown[] }) => list(s.r).length > list(t.r).length,
        ),
};

/** The last games of Deep Visualization, by when they ended. */
const log: Rule = {
    merge: (a, b) =>
        union(
            a,
            b,
            (g: number[]) => g[0],
            (g: number[]) => g[0],
            500,
        ),
};

/** "done": Level 1 was finished before its first two stages were added. */
const mates: Rule = { merge: (a, b) => (a === 'done' || b === 'done' ? 'done' : (a ?? b)) };

const RUNS: Record<string, Rule> = { sessions, level, tut: flag, coords: latest, play: latest };

/**
 * What is saved to the account and how it is joined. Everything else stays in the browser: the
 * sound, and notes of the app to itself on how its values are numbered.
 */
export const RULES: Record<DojoDrillsProgressPart, Record<string, Rule>> = {
    'blindfold-puzzles': {
        sets6: sets,
        rsets3: sets,
        totals,
        rtotals: totals,
        mates1: mates,
        tut: flags,
        tutOpen: flags,
        coach: latest,
        cal: latest,
        push: latest,
        open: latest,
        last: latest,
        live: latest,
        hard: latest,
    },
    'square-color': RUNS,
    'piece-vision': RUNS,
    'frozen-board': { sets: stoneSets, sessions, halfway: latest, next: latest, tut: flag },
    'follow-game': {
        done: games,
        log,
        total: sum,
        streak: latest,
        level: latest,
        known: flag,
        tut: flag,
    },
};

/** Joins a part of the account with what is in this browser. */
export function mergePart(
    part: DojoDrillsProgressPart,
    account: Values,
    here: Values,
    base: Values,
): Values {
    const merged: Values = { ...account };
    for (const [key, rule] of Object.entries(RULES[part])) {
        if (here[key] === undefined) continue;
        merged[key] =
            account[key] === undefined && rule !== sum && rule !== totals
                ? here[key]
                : rule.merge(account[key], here[key], base[key]);
    }
    return merged;
}

/** What to remember of a part once the account has it. */
export function baseOf(part: DojoDrillsProgressPart, here: Values): Values {
    const base: Values = {};
    for (const [key, rule] of Object.entries(RULES[part])) {
        if (rule.toBase && here[key] !== undefined) base[key] = rule.toBase(here[key]);
    }
    return base;
}
