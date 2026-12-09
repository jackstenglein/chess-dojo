import { RatingSystem } from '@/database/user';
import { describe, expect, it } from 'vitest';
import { aggregateResults, UnifiedResult } from './results';

function result(overrides: Partial<UnifiedResult>): UnifiedResult {
    return {
        id: 'r',
        platform: RatingSystem.Lichess,
        url: '',
        date: 0,
        opponent: 'Them',
        color: 'white',
        outcome: 'win',
        timeClass: 'classical',
        ...overrides,
    };
}

describe('aggregateResults', () => {
    it('totals results overall, by platform and by color', () => {
        const aggregated = aggregateResults([
            result({ outcome: 'win', opponentRating: 1600 }),
            result({ outcome: 'loss', color: 'black', opponentRating: 1500 }),
            result({ outcome: 'draw', platform: RatingSystem.Chesscom, opponentRating: 1700 }),
        ]);
        expect(aggregated.overall).toMatchObject({ games: 3, wins: 1, losses: 1, draws: 1 });
        expect(aggregated.byPlatform[RatingSystem.Lichess]?.games).toBe(2);
        expect(aggregated.byPlatform[RatingSystem.Chesscom]?.draws).toBe(1);
        expect(aggregated.byColor.white.games).toBe(2);
        expect(aggregated.byColor.black.losses).toBe(1);
        expect(aggregated.avgOpponentRating).toBe(1600);
        expect(aggregated.bestWin?.opponentRating).toBe(1600);
    });

    it('finds the longest run of wins', () => {
        const outcomes = ['win', 'win', 'loss', 'win', 'win', 'win', 'draw'] as const;
        const aggregated = aggregateResults(outcomes.map((outcome) => result({ outcome })));
        expect(aggregated.bestWinStreak).toBe(3);
    });

    it('leaves the performance out when no opponent rating is known', () => {
        expect(aggregateResults([result({})]).performance).toBeUndefined();
    });
});
