import {
    ADMIN_SCORE_WINDOWS,
    AdminScorecard,
    AdminScoreValue,
    AdminStatsSnapshot,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { starterTaskTimes, StatsUser } from './stats';

const DAY_MS = 24 * 60 * 60 * 1000;
/** How many days the daily series go back. */
export const SCORE_SERIES_DAYS = 30;
const LONGEST = Math.max(...ADMIN_SCORE_WINDOWS);

/**
 * Collects the key metrics of the last 1, 7 and 30 full days, each against the
 * same number of days before, with a daily series for a trend line.
 */
export class ScorecardBuilder {
    /** The last full day (UTC), in days since 1970-01-01. */
    readonly endDay: number;
    private readonly metrics: Record<string, AdminScoreValue[]> = {};
    private readonly series: Record<string, (number | null)[]> = {};

    constructor(endDay: number) {
        this.endDay = endDay;
    }

    /** The last full day (UTC) before the given time. */
    static lastFullDay(now: Date): number {
        return Math.floor(now.getTime() / DAY_MS) - 1;
    }

    private rows(key: string, fill: number | null) {
        this.metrics[key] ??= ADMIN_SCORE_WINDOWS.map(() => ({ current: fill, previous: fill }));
        this.series[key] ??= new Array<number | null>(SCORE_SERIES_DAYS).fill(fill);
        return { metric: this.metrics[key], series: this.series[key] };
    }

    /** Makes sure the metric is reported, as zeros, even if nothing is added to it. */
    declare(...keys: string[]) {
        keys.forEach((key) => this.rows(key, 0));
    }

    /** Makes sure the total is reported, as unknown, even without a value for any day. */
    declareLevels(...keys: string[]) {
        keys.forEach((key) => this.rows(key, null));
    }

    /** Adds an amount that happened on a day (in days since 1970-01-01). */
    add(key: string, day: number, amount = 1) {
        const { metric, series } = this.rows(key, 0);
        const ago = this.endDay - day;
        if (ago < 0 || ago >= 2 * LONGEST) return;
        ADMIN_SCORE_WINDOWS.forEach((days, i) => {
            if (ago < days) metric[i].current = (metric[i].current ?? 0) + amount;
            else if (ago < 2 * days) metric[i].previous = (metric[i].previous ?? 0) + amount;
        });
        if (ago < SCORE_SERIES_DAYS) {
            const index = SCORE_SERIES_DAYS - 1 - ago;
            series[index] = (series[index] ?? 0) + amount;
        }
    }

    /**
     * Counts one member once in every window (and on every day) they appear in.
     * @param days The days the member did the thing, in days since 1970-01-01.
     */
    addMember(key: string, days: Iterable<number>) {
        const { metric, series } = this.rows(key, 0);
        const agos = new Set<number>();
        for (const day of days) {
            const ago = this.endDay - day;
            if (ago >= 0 && ago < 2 * LONGEST) agos.add(ago);
        }
        if (agos.size === 0) return;
        ADMIN_SCORE_WINDOWS.forEach((window, i) => {
            let current = false;
            let previous = false;
            for (const ago of agos) {
                if (ago < window) current = true;
                else if (ago < 2 * window) previous = true;
            }
            if (current) metric[i].current = (metric[i].current ?? 0) + 1;
            if (previous) metric[i].previous = (metric[i].previous ?? 0) + 1;
        });
        for (const ago of agos) {
            if (ago < SCORE_SERIES_DAYS) {
                const index = SCORE_SERIES_DAYS - 1 - ago;
                series[index] = (series[index] ?? 0) + 1;
            }
        }
    }

    /**
     * Sets a total as it stood at the end of a day. Its windows compare the last
     * full day with the same total that many days earlier; unknown days stay null.
     */
    setLevel(key: string, day: number, value: number) {
        const { metric, series } = this.rows(key, null);
        const ago = this.endDay - day;
        ADMIN_SCORE_WINDOWS.forEach((days, i) => {
            if (ago === 0) metric[i].current = value;
            if (ago === days) metric[i].previous = value;
        });
        if (ago >= 0 && ago < SCORE_SERIES_DAYS) series[SCORE_SERIES_DAYS - 1 - ago] = value;
    }

    build(): AdminScorecard {
        return {
            endDay: new Date(this.endDay * DAY_MS).toISOString().slice(0, 10),
            metrics: this.metrics,
            series: this.series,
        };
    }
}

const epochDay = (time: number) => Math.floor(time / DAY_MS);

/**
 * The account side of the scorecard: sign-ups, totals from the nightly
 * snapshots, Starter Plan activity and custom plans made.
 */
export function computeAccountScorecard(
    users: Iterable<StatsUser>,
    history: AdminStatsSnapshot[],
    now: Date,
): AdminScorecard {
    const card = new ScorecardBuilder(ScorecardBuilder.lastFullDay(now));
    card.declare('signups', 'starterMembers', 'customPlans');

    for (const user of users) {
        const created = Date.parse(user.createdAt ?? '');
        if (!Number.isNaN(created)) card.add('signups', epochDay(created));

        const starterDays = starterTaskTimes(user.tutorials).map(epochDay);
        if (starterDays.length) card.addMember('starterMembers', starterDays);

        for (const plan of user.customPlans ?? []) {
            const made = Date.parse(plan?.createdAt ?? '');
            if (!Number.isNaN(made)) card.add('customPlans', epochDay(made));
        }
    }

    card.declareLevels('accounts', 'free', 'paying');
    for (const snapshot of history) {
        const day = epochDay(Date.parse(`${snapshot.date}T00:00:00Z`));
        card.setLevel('accounts', day, snapshot.accounts);
        card.setLevel('free', day, snapshot.free);
        card.setLevel('paying', day, snapshot.paying);
    }
    return card.build();
}
