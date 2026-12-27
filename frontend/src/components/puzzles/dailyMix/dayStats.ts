import {
    DAILY_MIX_SIZE,
    DailyMixLeader,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';

/** How everyone did on a day, over the finished sets of members. */
export interface DayStats {
    players: number;
    /** Finished sets. */
    sets: number;
    /** Puzzles solved. */
    solved: number;
    /** The average number of puzzles solved in a set. */
    score: number;
    /** The average time for a set, in milliseconds. */
    ms: number;
}

/** Adds up the leaderboard of a day, which lists everyone who finished a set. */
export function dayStats(leaders: DailyMixLeader[]): DayStats {
    const sum = (key: 'correct' | 'total' | 'ms') => leaders.reduce((n, l) => n + l[key], 0);
    const sets = sum('total') / DAILY_MIX_SIZE;
    const solved = sum('correct');
    return {
        players: leaders.length,
        sets,
        solved,
        score: sets && solved / sets,
        ms: sets && sum('ms') / sets,
    };
}
