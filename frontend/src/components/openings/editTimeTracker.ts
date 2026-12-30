const MS_PER_MINUTE = 60_000;

/** A gap between inputs longer than this counts as being away. */
export const EDIT_TIME_IDLE_CUTOFF_SECONDS = 3 * 60;

/** Minutes of editing that accumulate before they are logged to the training plan. */
export const EDIT_TIME_FLUSH_MINUTES = 5;

/**
 * Accumulates the time someone actively works on something. Each input credits the time
 * since the previous input, unless that gap is longer than the idle cutoff, in which case
 * the whole gap is dropped. Time after the latest input is never credited until the next
 * input arrives, so walking away never adds time.
 */
export class EditTimeTracker {
    private activeMs = 0;
    private lastActivityAt: number;
    private paused = false;

    constructor(
        now: number,
        private readonly idleCutoffMs: number,
    ) {
        this.lastActivityAt = now;
    }

    /** Records an input at `now`. */
    activity(now: number) {
        if (this.paused) {
            this.resume(now);
        }
        const gap = now - this.lastActivityAt;
        if (gap > 0 && gap <= this.idleCutoffMs) {
            this.activeMs += gap;
        }
        this.lastActivityAt = now;
    }

    /** Stops counting, e.g. while the tab is hidden. The next input resumes. */
    pause() {
        this.paused = true;
    }

    /** Starts counting again from `now`; the time spent paused is not credited. */
    resume(now: number) {
        this.paused = false;
        this.lastActivityAt = now;
    }

    /** Whole minutes accumulated and not yet taken. */
    get pendingMinutes(): number {
        return Math.floor(this.activeMs / MS_PER_MINUTE);
    }

    /** Removes and returns all whole minutes accumulated. Leftover seconds stay. */
    takeMinutes(): number {
        const minutes = this.pendingMinutes;
        this.activeMs -= minutes * MS_PER_MINUTE;
        return minutes;
    }

    /** Removes and returns all the time accumulated, in milliseconds. */
    takeMs(): number {
        const ms = this.activeMs;
        this.activeMs = 0;
        return ms;
    }

    /** Puts minutes back, e.g. after a failed save, so they are retried with the next flush. */
    giveBack(minutes: number) {
        this.activeMs += minutes * MS_PER_MINUTE;
    }
}
