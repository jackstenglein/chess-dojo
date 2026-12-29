import {
    LiveClassRecordingViews,
    LiveClassViews,
} from '@jackstenglein/chess-dojo-common/src/liveClasses/api';

export type ClassSort = 'total' | 'average' | 'recordings';
export type RecordingSort = 'popular' | 'newest' | 'oldest';

export interface ClassViewsRow {
    liveClass: LiveClassViews;
    /** The number of recordings. */
    recordings: number;
    /** The views of every recording together. */
    total: number;
    /** The views per recording, leaving out recordings without a count. */
    average: number;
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
