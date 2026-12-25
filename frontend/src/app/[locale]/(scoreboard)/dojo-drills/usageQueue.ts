import {
    DOJO_DRILLS_EVENTS_MAX,
    DojoDrillsEvent,
    dojoDrillsEventSchema,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/api';

/** The most events kept while they cannot be sent. The oldest go first. */
const QUEUE_MAX = 500;

/** Saves a batch of events. Rejects if it could not. */
export type SendEvents = (events: DojoDrillsEvent[]) => Promise<unknown>;

/**
 * Holds what a member did in Dojo Drills until it has been saved. The events are kept in the
 * browser, per member, so those left over when the page closes go out on the next visit. Each one
 * has an id, so sending one twice does no harm.
 */
export class UsageQueue {
    private readonly key: string;
    private sending = false;

    constructor(
        username: string,
        private readonly send: SendEvents,
    ) {
        this.key = `dojoDrills.usage.${username}`;
    }

    /** Adds an event from the app. Anything that is not a valid event is ignored. */
    add(event: unknown) {
        const parsed = dojoDrillsEventSchema.safeParse({
            ...(typeof event === 'object' ? event : {}),
            id: crypto.randomUUID(),
            at: new Date().toISOString(),
        });
        if (parsed.success) {
            this.write([...this.read(), parsed.data].slice(-QUEUE_MAX));
        }
    }

    /** Returns how many events are waiting. */
    get size() {
        return this.read().length;
    }

    /** Sends what is waiting, a batch at a time. What fails stays for the next time. */
    async flush() {
        if (this.sending) return;
        this.sending = true;
        try {
            for (let batch = this.next(); batch.length > 0; batch = this.next()) {
                await this.send(batch);
                const sent = new Set(batch.map((e) => e.id));
                this.write(this.read().filter((e) => !sent.has(e.id)));
            }
        } catch {
            // Offline or a server error: tried again later.
        } finally {
            this.sending = false;
        }
    }

    private next() {
        return this.read().slice(0, DOJO_DRILLS_EVENTS_MAX);
    }

    private memory: DojoDrillsEvent[] = [];

    private read(): DojoDrillsEvent[] {
        try {
            const saved = localStorage.getItem(this.key);
            return saved ? (JSON.parse(saved) as DojoDrillsEvent[]) : [];
        } catch {
            return this.memory;
        }
    }

    private write(events: DojoDrillsEvent[]) {
        this.memory = events;
        try {
            localStorage.setItem(this.key, JSON.stringify(events));
        } catch {
            // No storage (private browsing): kept in memory only.
        }
    }
}
