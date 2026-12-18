import { ScoreboardSummary } from '@/database/scoreboard';
import { User } from '@/database/user';
import { describe, expect, it } from 'vitest';
import {
    getTimeManagementLeaderboardEntries,
    TIME_MANAGEMENT_LEADERBOARD_MIN_GAMES,
} from './TimeManagementLeaderboard';

function makeUser(
    username: string,
    displayName: string,
    dojoCohort: string,
    timeManagementRating?: { currentRating: number; numGames: number; area?: number },
): User {
    return {
        username,
        displayName,
        dojoCohort,
        timeManagementRating,
    } as User;
}

describe('getTimeManagementLeaderboardEntries', () => {
    it('filters to users with at least 20 rated games and sorts by rating descending', () => {
        const rows = [
            makeUser('no-rating', 'No Rating', '1500-1600'),
            makeUser('too-few', 'Too Few', '1500-1600', {
                currentRating: 2950,
                numGames: TIME_MANAGEMENT_LEADERBOARD_MIN_GAMES - 1,
                area: 10,
            }),
            makeUser('alice', 'Alice', '1500-1600', {
                currentRating: 2600,
                numGames: 20,
                area: -45,
            }),
            makeUser('bob', 'Bob', '1500-1600', {
                currentRating: 2750,
                numGames: 35,
                area: 12,
            }),
            makeUser('carol', 'Carol', '1500-1600', {
                currentRating: 2600,
                numGames: 40,
                area: 5,
            }),
        ];

        const entries = getTimeManagementLeaderboardEntries(rows);
        expect(entries).toEqual([
            {
                rank: 1,
                username: 'bob',
                displayName: 'Bob',
                dojoCohort: '1500-1600',
                currentRating: 2750,
                numGames: 35,
                area: 12,
            },
            {
                rank: 2,
                username: 'carol',
                displayName: 'Carol',
                dojoCohort: '1500-1600',
                currentRating: 2600,
                numGames: 40,
                area: 5,
            },
            {
                rank: 3,
                username: 'alice',
                displayName: 'Alice',
                dojoCohort: '1500-1600',
                currentRating: 2600,
                numGames: 20,
                area: -45,
            },
        ]);
    });

    it('supports Full Dojo ScoreboardSummary rows across cohorts', () => {
        const summaries = [
            {
                username: 'p1',
                displayName: 'Player One',
                dojoCohort: '2300-2400',
                timeManagementRating: { currentRating: 2810, numGames: 25, area: -10 },
            },
            {
                username: 'p2',
                displayName: 'Player Two',
                dojoCohort: '1500-1600',
                timeManagementRating: { currentRating: 2890, numGames: 20, area: 5 },
            },
            {
                username: 'p3',
                displayName: 'Not Enough Games',
                dojoCohort: '1800-1900',
                timeManagementRating: { currentRating: 2990, numGames: 19, area: 0 },
            },
        ] as ScoreboardSummary[];

        const entries = getTimeManagementLeaderboardEntries(summaries);
        expect(
            entries.map((e) => ({ rank: e.rank, username: e.username, cohort: e.dojoCohort })),
        ).toEqual([
            { rank: 1, username: 'p2', cohort: '1500-1600' },
            { rank: 2, username: 'p1', cohort: '2300-2400' },
        ]);
    });
});
