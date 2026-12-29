import {
    LiveClassOpens,
    LiveClassRecordingViews,
    LiveClassViews,
} from '@jackstenglein/chess-dojo-common/src/liveClasses/api';

export type ClassSort = 'total' | 'average' | 'recordings' | 'viewers';
export type RecordingSort = 'popular' | 'newest' | 'oldest';

export interface ClassViewsRow {
    liveClass: LiveClassViews;
    /** The number of recordings. */
    recordings: number;
    /** The views of every recording together. */
    total: number;
    /** The views per recording, leaving out recordings without a count. */
    average: number;
    /** The number of different members who opened a recording. */
    viewers: number;
    /** The most viewed recording, if any recording was viewed. */
    top?: LiveClassRecordingViews;
    /** The number of recordings without a count. */
    missing: number;
}

/** Totals up the views of a class. */
export function classViewsRow(liveClass: LiveClassViews): ClassViewsRow {
    const counted = liveClass.recordings.filter((r) => r.views !== undefined);
    const total = counted.reduce((sum, r) => sum + (r.views ?? 0), 0);
    return {
        liveClass,
        recordings: liveClass.recordings.length,
        total,
        average: counted.length > 0 ? total / counted.length : 0,
        viewers: liveClass.viewers,
        top: total > 0 ? sortRecordings(counted, 'popular')[0] : undefined,
        missing: liveClass.recordings.length - counted.length,
    };
}

/** Returns the classes from the highest to the lowest value of the given column. */
export function sortClasses(rows: ClassViewsRow[], sort: ClassSort): ClassViewsRow[] {
    return [...rows].sort(
        (a, b) => b[sort] - a[sort] || a.liveClass.name.localeCompare(b.liveClass.name),
    );
}

/** Returns the recordings in the given order. Recordings without a count are last by views. */
export function sortRecordings(
    recordings: LiveClassRecordingViews[],
    sort: RecordingSort,
): LiveClassRecordingViews[] {
    return [...recordings].sort((a, b) => {
        if (sort === 'oldest') {
            return a.date.localeCompare(b.date);
        }
        const byViews = sort === 'popular' ? (b.views ?? -1) - (a.views ?? -1) : 0;
        return byViews || b.date.localeCompare(a.date);
    });
}

/** What the monthly charts and table count. */
export type MonthMeasure = 'views' | 'viewers';

/** Returns every month from the first to the last with views, so quiet months show as 0. */
export function monthsOf({ months }: Pick<LiveClassOpens, 'months'>): string[] {
    if (months.length === 0) {
        return [];
    }
    const last = months[months.length - 1].month;
    const result = [months[0].month];
    while (result[result.length - 1] < last) {
        const [year, month] = result[result.length - 1].split('-').map(Number);
        result.push(new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7));
    }
    return result;
}

/** Returns the measure for each of the given months, 0 for months without views. */
export function monthValues(
    { months }: Pick<LiveClassOpens, 'months'>,
    keys: string[],
    measure: MonthMeasure,
): number[] {
    const byMonth = new Map(months.map((m) => [m.month, m[measure]]));
    return keys.map((key) => byMonth.get(key) ?? 0);
}
