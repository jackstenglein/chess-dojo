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
});
