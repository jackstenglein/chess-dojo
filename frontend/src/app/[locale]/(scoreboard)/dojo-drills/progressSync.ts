import {
    DOJO_DRILLS_PROGRESS_PARTS,
    DojoDrillsProgressPart,
    DojoDrillsSavedPart,
    GetDojoDrillsProgressResponse,
    SaveDojoDrillsProgressRequest,
    SaveDojoDrillsProgressResponse,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/progress';
import { baseOf, mergePart, RULES, Values } from './progressMerge';

/** How progress is loaded and saved. `save` rejects with a 409 if another device saved since. */
export interface ProgressApi {
    load: () => Promise<GetDojoDrillsProgressResponse>;
    save: (request: SaveDojoDrillsProgressRequest) => Promise<SaveDojoDrillsProgressResponse>;
}

/** The ids of the last saves, kept with a part, so a save whose answer was lost is recognized. */
const SAVES = '$saves';
const SAVES_KEPT = 10;
/** How often a save is tried when other devices keep saving first. */
const TRIES = 4;

const PREFIX = 'dojoDrills.progress';
const OWNER = `${PREFIX}.owner`;
const BASE = `${PREFIX}.base`;
const stashKey = (username: string) => `${PREFIX}.stash.${username}`;

/** What this browser remembers of a part. */
interface Known {
    /** What it had when it last agreed with the account. */
    base: Values;
    /** A save that was sent and not yet answered, and the base once it is known to have worked. */
    sent?: { id: string; base: Values };
}

function statusOf(err: unknown) {
    return (err as { response?: { status?: number } } | undefined)?.response?.status ?? 0;
}

/** Whether two parts hold the same, whatever the order of their keys. */
function isSame(a: Values, b: Values) {
    const text = (v: Values) =>
        JSON.stringify({ ...v, [SAVES]: undefined }, (_, x: unknown) =>
            typeof x === 'object' && x !== null && !Array.isArray(x)
                ? Object.fromEntries(Object.entries(x).sort(([k], [l]) => (k < l ? -1 : 1)))
                : x,
        );
    return text(a) === text(b);
}

/**
 * Keeps a member's levels, sets and stats in the drills the same on all their devices.
 * The drills save to localStorage. This joins that with the account when the drills open, and
 * saves what has changed to the account while they are in use. Nothing is lost when a save fails:
 * the browser still has it, and it is sent the next time.
 */
export class ProgressSync {
    private account?: GetDojoDrillsProgressResponse['parts'];
    private saving?: Promise<void>;
    /** Whether the drills have opened, and so brought their own values up to date. */
    private opened = false;

    constructor(
        private readonly username: string,
        private readonly api: ProgressApi,
    ) {}

    /**
     * Makes the values in this browser those of this member. If someone else was signed in
     * before, theirs are put aside until they are back. Call it before the drills open.
     */
    claim() {
        try {
            const owner = localStorage.getItem(OWNER);
            if (owner && owner !== this.username) {
                const keys = this.allKeys();
                const theirs = Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)]));
                keys.forEach((k) => localStorage.removeItem(k));
                try {
                    localStorage.setItem(stashKey(owner), JSON.stringify(theirs));
                } catch {
                    // No room for it: the account has what was saved.
                }
                const mine = localStorage.getItem(stashKey(this.username));
                if (mine) {
                    localStorage.removeItem(stashKey(this.username));
                    for (const [k, v] of Object.entries(JSON.parse(mine) as Record<string, string>))
                        localStorage.setItem(k, v);
                }
            }
            localStorage.setItem(OWNER, this.username);
        } catch {
            // No storage (private browsing).
        }
    }

    /** Loads the account's progress. Returns whether it could. */
    async load(): Promise<boolean> {
        try {
            this.account = (await this.api.load()).parts;
        } catch {
            return false;
        }
        for (const part of DOJO_DRILLS_PROGRESS_PARTS) this.settle(part);
        return true;
    }

    /**
     * Joins the account's progress into this browser. The drills call it as they open, once
     * their own values are up to date and before they show anything.
     */
    apply() {
        this.opened = true;
        if (!this.account || this.saving || !this.isOwner()) return;
        for (const part of DOJO_DRILLS_PROGRESS_PARTS) {
            const saved = this.account[part];
            if (!saved) continue;
            const known = this.known(part);
            const merged = mergePart(part, saved.data, this.read(part), known.base);
            try {
                this.write(part, merged);
            } catch {
                continue; // The browser is out of room.
            }
            // From here on the account's values are what later changes are counted from.
            this.remember(part, { base: baseOf(part, saved.data) });
        }
    }

    /** Saves what the account does not have yet. */
    save(): Promise<void> {
        this.saving ??= this.saveAll().finally(() => (this.saving = undefined));
        return this.saving;
    }

    private async saveAll() {
        // Someone else signed in on another tab: these are not this member's values any more.
        if (!this.opened || !this.isOwner()) return;
        if (!this.account && !(await this.load())) return;
        for (const part of DOJO_DRILLS_PROGRESS_PARTS) {
            try {
                await this.savePart(part);
            } catch {
                // Offline or a server error: tried again later. A part that was turned down does
                // not hold up the others.
                if (!this.account) return;
            }
        }
    }

    private async savePart(part: DojoDrillsProgressPart) {
        for (let i = 0; i < TRIES; i++) {
            if (!this.isOwner()) return;
            const here = this.read(part);
            if (Object.keys(here).length === 0) return;
            const saved: DojoDrillsSavedPart = this.account?.[part] ?? { data: {}, version: 0 };
            const known = this.known(part);
            const merged = mergePart(part, saved.data, here, known.base);
            if (isSame(merged, saved.data)) return;

            const id = crypto.randomUUID();
            const before = Array.isArray(saved.data[SAVES]) ? (saved.data[SAVES] as string[]) : [];
            merged[SAVES] = [...before, id].slice(-SAVES_KEPT);
            const base = baseOf(part, here);
            this.remember(part, { ...known, sent: { id, base } });
            try {
                const { version } = await this.api.save({
                    part,
                    data: merged,
                    baseVersion: saved.version,
                });
                this.account = { ...this.account, [part]: { data: merged, version } };
                this.remember(part, { base });
                return;
            } catch (err) {
                const status = statusOf(err);
                if (status >= 400 && status < 500 && status !== 409) throw err;
                // What the account has now is not known: it is loaded again before the next try.
                this.account = undefined;
                if (status !== 409 || !(await this.load())) throw err;
            }
        }
    }

    /** Takes note of a save that worked although its answer never came. */
    private settle(part: DojoDrillsProgressPart) {
        const known = this.known(part);
        if (!known.sent) return;
        const saves = this.account?.[part]?.data[SAVES];
        const worked = Array.isArray(saves) && saves.includes(known.sent.id);
        this.remember(part, { base: worked ? known.sent.base : known.base });
    }

    private isOwner() {
        try {
            return localStorage.getItem(OWNER) === this.username;
        } catch {
            return false;
        }
    }

    private allKeys() {
        return Object.keys(localStorage).filter(
            (k) => k === BASE || DOJO_DRILLS_PROGRESS_PARTS.some((p) => k.startsWith(`${p}:`)),
        );
    }

    private read(part: DojoDrillsProgressPart): Values {
        const values: Values = {};
        for (const key of Object.keys(RULES[part])) {
            try {
                const saved = localStorage.getItem(`${part}:${key}`);
                if (saved !== null) values[key] = JSON.parse(saved);
            } catch {
                // Not readable: as if it were not there.
            }
        }
        return values;
    }

    private write(part: DojoDrillsProgressPart, values: Values) {
        for (const key of Object.keys(RULES[part])) {
            if (values[key] === undefined) continue;
            localStorage.setItem(`${part}:${key}`, JSON.stringify(values[key]));
        }
    }

    private known(part: DojoDrillsProgressPart): Known {
        return this.allKnown()[part] ?? { base: {} };
    }

    private allKnown(): Partial<Record<DojoDrillsProgressPart, Known>> {
        try {
            return JSON.parse(localStorage.getItem(BASE) ?? '{}') as ReturnType<
                ProgressSync['allKnown']
            >;
        } catch {
            return {};
        }
    }

    private remember(part: DojoDrillsProgressPart, known: Known) {
        try {
            localStorage.setItem(BASE, JSON.stringify({ ...this.allKnown(), [part]: known }));
        } catch {
            // No storage.
        }
    }
}
