import {
    DojoDrillsSavedPart,
    SaveDojoDrillsProgressRequest,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/progress';
import { beforeEach, describe, expect, it } from 'vitest';
import { ProgressSync } from './progressSync';

/** Stands in for the Dojo server. */
class Server {
    parts: Record<string, DojoDrillsSavedPart> = {};
    saves = 0;
    online = true;
    /** The next save is kept, but the answer is lost. */
    loseAnswer = false;
    /** Runs just before a save, as another device would. */
    before?: () => Promise<void>;

    load = () =>
        this.online
            ? Promise.resolve({ parts: structuredClone(this.parts) })
            : Promise.reject(new Error('offline'));

    save = async ({ part, data, baseVersion }: SaveDojoDrillsProgressRequest) => {
        const before = this.before;
        this.before = undefined;
        await before?.();
        if (!this.online) throw new Error('offline');
        if ((this.parts[part]?.version ?? 0) !== baseVersion)
            throw Object.assign(new Error('conflict'), { response: { status: 409 } });
        this.saves++;
        this.parts[part] = structuredClone({ data, version: baseVersion + 1 });
        if (this.loseAnswer) {
            this.loseAnswer = false;
            throw new Error('timeout');
        }
        return { version: baseVersion + 1 };
    };
}

/** Everything in localStorage. */
function contents() {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '');
    return Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k) ?? '']));
}

/** A browser: what it has saved while another one is in use. */
class Device {
    private saved: Record<string, string> = {};
    sync!: ProgressSync;

    constructor(
        private readonly server: Server,
        private readonly username = 'a',
    ) {}

    /** Does something on this device. */
    async use<T>(what: () => T | Promise<T>): Promise<T> {
        const other = contents();
        localStorage.clear();
        for (const [k, v] of Object.entries(this.saved)) localStorage.setItem(k, v);
        const result = await what();
        this.saved = contents();
        localStorage.clear();
        for (const [k, v] of Object.entries(other)) localStorage.setItem(k, v);
        return result;
    }

    /** Opens the page. */
    open(username = this.username) {
        return this.use(async () => {
            this.sync = new ProgressSync(username, this.server);
            this.sync.claim();
            await this.sync.load();
            this.sync.apply();
        });
    }

    save() {
        return this.use(() => this.sync.save());
    }

    set(values: Record<string, unknown>) {
        return this.use(() => {
            for (const [k, v] of Object.entries(values)) localStorage.setItem(k, JSON.stringify(v));
        });
    }

    get(key: string) {
        return this.use(() => JSON.parse(localStorage.getItem(key) ?? 'null') as unknown);
    }
}

const B = 'blindfold-puzzles:';
const set = (best: number, cleared = true) => ({ best, clean: 3, cleared, perfect: false });
const totals = (solved: number, more = {}) => ({
    solved,
    clean: solved,
    n: solved,
    t: solved * 1000,
    by: { 1: { n: solved, t: solved * 1000 } },
    ...more,
});

describe('ProgressSync', () => {
    let server: Server;
    let phone: Device;
    let laptop: Device;

    beforeEach(() => {
        localStorage.clear();
        server = new Server();
        phone = new Device(server);
        laptop = new Device(server);
    });

    it('brings progress from before there were accounts to another device', async () => {
        const old = {
            [`${B}sets6`]: { '1-1': set(500) },
            [`${B}totals`]: totals(5),
            'square-color:level': { lv: 3, b: 0 },
            'piece-vision:sessions': [{ at: 1, r: [1] }],
            'frozen-board:sets': { '1-1': { c: 4, ms: 9 } },
            'follow-game:done': { g: [3, 9, 100] },
        };
        await phone.set(old);
        await phone.open();
        await phone.save();
        await laptop.open();
        for (const [k, v] of Object.entries(old)) expect(await laptop.get(k)).toEqual(v);
    });

    it('adds up what was played on two devices, once', async () => {
        await phone.set({ [`${B}totals`]: totals(5, { streak: 4, fast: 900 }) });
        await laptop.set({ [`${B}totals`]: totals(7, { streak: 6, fast: 1200 }) });
        await phone.open();
        await phone.save();
        await laptop.open();
        expect(await laptop.get(`${B}totals`)).toEqual(totals(12, { streak: 6, fast: 900 }));
        await laptop.save();
        for (let i = 0; i < 3; i++) {
            for (const d of [phone, laptop]) {
                await d.open();
                await d.save();
                expect(await d.get(`${B}totals`)).toEqual(totals(12, { streak: 6, fast: 900 }));
            }
        }
    });

    it('does not save when nothing changed', async () => {
        await phone.set({ [`${B}sets6`]: { '1-1': set(500) }, 'follow-game:total': { ms: 5 } });
        await phone.open();
        await phone.save();
        expect(server.saves).toBe(2);
        await phone.save();
        await phone.open();
        await phone.save();
        expect(server.saves).toBe(2);
    });

    it('keeps both when two devices are in use at the same time', async () => {
        await phone.open();
        await laptop.open();
        await phone.set({ 'follow-game:total': { ms: 10, by: { 0: [1, 1, 1] }, pace: [5, 1] } });
        await laptop.set({ 'follow-game:total': { ms: 20, by: { 0: [2, 0, 1] }, pace: [7, 2] } });
        await phone.save();
        await laptop.save();
        const both = { ms: 30, by: { 0: [3, 1, 2] }, pace: [12, 3] };
        expect(server.parts['follow-game'].data.total).toEqual(both);
        // The laptop was not told what the phone did yet, and goes on from its own numbers.
        await laptop.set({ 'follow-game:total': { ms: 25, by: { 0: [2, 0, 1] }, pace: [7, 2] } });
        await laptop.save();
        expect(server.parts['follow-game'].data.total).toEqual({ ...both, ms: 35 });
        await phone.open();
        expect(await phone.get('follow-game:total')).toEqual({ ...both, ms: 35 });
    });

    it('tries again when another device saves in between', async () => {
        await phone.open();
        await laptop.open();
        await phone.set({
            'frozen-board:sets': { '1-1': { c: 3, ms: 9 }, '1-2': { c: 5, ms: 9 } },
        });
        await laptop.set({ 'frozen-board:sets': { '1-1': { c: 4, ms: 9 } } });
        server.before = () => laptop.save();
        await phone.save();
        expect(server.parts['frozen-board'].data.sets).toEqual({
            '1-1': { c: 4, ms: 9 },
            '1-2': { c: 5, ms: 9 },
        });
    });

    it('does not count twice when the answer to a save is lost', async () => {
        for (const reopen of [false, true]) {
            server.parts = {};
            const device = new Device(server);
            await device.open();
            await device.set({ [`${B}totals`]: totals(5) });
            server.loseAnswer = true;
            await device.save();
            if (reopen) await device.open();
            await device.set({ [`${B}totals`]: totals(6) });
            await device.save();
            expect(server.parts['blindfold-puzzles'].data.totals).toEqual(totals(6));
        }
    });

    it('sends what was done offline later', async () => {
        server.online = false;
        await phone.open();
        await phone.set({ 'square-color:level': { lv: 2, b: 5 } });
        await phone.save();
        server.online = true;
        await phone.save();
        expect(server.parts['square-color'].data.level).toEqual({ lv: 2, b: 5 });
    });

    it('never lowers a level, a star or a best', async () => {
        await phone.set({
            'piece-vision:level': { lv: 4, n: 1 },
            [`${B}sets6`]: { '1-1': set(900) },
            'follow-game:done': { g: [3, 9, 100] },
        });
        await phone.open();
        await phone.save();
        await laptop.set({
            'piece-vision:level': { lv: 2, n: 2 },
            [`${B}sets6`]: { '1-1': set(100, false), '1-2': set(200) },
            'follow-game:done': { g: [2, 9, 50] },
        });
        await laptop.open();
        expect(await laptop.get('piece-vision:level')).toEqual({ lv: 4, n: 1 });
        expect(await laptop.get(`${B}sets6`)).toEqual({ '1-1': set(900), '1-2': set(200) });
        expect(await laptop.get('follow-game:done')).toEqual({ g: [3, 9, 100] });
    });

    it('goes on with a set left halfway elsewhere, and forgets one that was finished', async () => {
        await phone.open();
        await phone.set({ 'frozen-board:halfway': { '1-4': { at: 1 } } });
        await phone.save();
        // A new device writes its empty values before it joins.
        await laptop.set({ 'frozen-board:halfway': {} });
        await laptop.open();
        expect(await laptop.get('frozen-board:halfway')).toEqual({ '1-4': { at: 1 } });
        await laptop.set({ 'frozen-board:halfway': {} });
        await laptop.save();
        await phone.open();
        expect(await phone.get('frozen-board:halfway')).toEqual({});
    });

    it('joins the runs, with the fuller one of a run that is on both', async () => {
        await phone.set({
            'square-color:sessions': [
                { at: 1, r: [1] },
                { at: 3, r: [1, 2] },
            ],
        });
        await laptop.set({
            'square-color:sessions': [
                { at: 2, r: [1] },
                { at: 3, r: [1] },
            ],
        });
        await phone.open();
        await phone.save();
        await laptop.open();
        expect(await laptop.get('square-color:sessions')).toEqual([
            { at: 1, r: [1] },
            { at: 2, r: [1] },
            { at: 3, r: [1, 2] },
        ]);
    });

    it('keeps two members on one browser apart', async () => {
        await phone.set({ 'square-color:level': { lv: 5, b: 0 } });
        await phone.open('a');
        const other = new Server();
        const a = phone.sync;
        Object.assign(phone, { server: other });
        await phone.open('b');
        expect(await phone.get('square-color:level')).toBeNull();
        await phone.set({ 'square-color:level': { lv: 2, b: 0 } });
        // The page of the first one, still open on another tab.
        await phone.use(() => a.save());
        expect(server.parts).toEqual({});
        await phone.save();
        expect(other.parts['square-color'].data.level).toEqual({ lv: 2, b: 0 });
        Object.assign(phone, { server });
        await phone.open('a');
        expect(await phone.get('square-color:level')).toEqual({ lv: 5, b: 0 });
    });

    it('does not save before the drills have opened', async () => {
        await phone.set({ [`${B}sets6`]: { '1-1': set(500) } });
        await phone.use(async () => {
            const sync = new ProgressSync('a', server);
            sync.claim();
            await sync.load();
            await sync.save();
        });
        expect(server.saves).toBe(0);
    });

    it('goes on with the other parts when one is turned down', async () => {
        await phone.set({ [`${B}sets6`]: { '1-1': set(500) }, 'square-color:level': { lv: 2 } });
        const save = server.save;
        server.save = (r) =>
            r.part === 'blindfold-puzzles'
                ? Promise.reject(Object.assign(new Error('large'), { response: { status: 413 } }))
                : save(r);
        await phone.open();
        await phone.save();
        expect(Object.keys(server.parts)).toEqual(['square-color']);
    });
});
