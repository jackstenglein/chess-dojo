import { compareCohorts } from '@/database/user';
import { DailyMixLeader } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { finishedDay } from './dailyMixText';

export type LeaderColumn =
    'name' | 'cohort' | 'score' | 'solved' | 'percent' | 'time' | 'date' | 'rating';

export interface LeaderSort {
    column: LeaderColumn;
    descending: boolean;
}

export type RankedLeader = DailyMixLeader & { rank: number };

/** The order the ranks go by. */
export const BY_RANK: LeaderSort = { column: 'rating', descending: true };

/** The columns that show their highest values at the first click. */
const HIGHEST_FIRST: LeaderColumn[] = ['cohort', 'score', 'solved', 'percent', 'rating'];

const COMPARE: Record<LeaderColumn, (a: DailyMixLeader, b: DailyMixLeader) => number> = {
    name: (a, b) => a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' }),
    cohort: (a, b) => compareCohorts(a.cohort, b.cohort),
    score: (a, b) => share(a) - share(b),
    solved: (a, b) => a.correct - b.correct,
    percent: (a, b) => share(a) - share(b),
    time: (a, b) => a.ms - b.ms,
    date: (a, b) => dayOf(a).localeCompare(dayOf(b)),
    rating: (a, b) => a.rating - b.rating,
};

const share = ({ correct, total }: DailyMixLeader) => correct / total;
const dayOf = ({ finished }: DailyMixLeader) => (finished ? finishedDay(finished) : '');

/** Returns the sort after a click on a column: its best first, and then the other way around. */
export function nextSort(sort: LeaderSort, column: LeaderColumn): LeaderSort {
    return {
        column,
        descending: sort.column === column ? !sort.descending : HIGHEST_FIRST.includes(column),
    };
}

/** Sorts the leaders of a board. Those who are level stay in the order of their rank. */
export function sortLeaders(leaders: RankedLeader[], sort: LeaderSort): RankedLeader[] {
    const direction = sort.descending ? -1 : 1;
    return [...leaders].sort((a, b) => {
        // Results without a day come last either way.
        if (sort.column === 'date' && !a.finished !== !b.finished) return a.finished ? -1 : 1;
        return direction * COMPARE[sort.column](a, b) || a.rank - b.rank;
    });
}
