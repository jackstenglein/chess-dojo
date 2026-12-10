import { assert, describe, test } from 'vitest';
import { EWMA_ALPHA, MIN_GAMES_FOR_ELO, newTimeManagementRating } from './timeManagement';

describe('newTimeManagementRating', () => {
    test('returns first game rating for undefined aggregate', () => {
        const result = newTimeManagementRating(undefined, 2000);

        assert.equal(result.currentRating, 2000);
        assert.equal(result.numGames, 1);
    });

    test('returns first game rating for empty aggregate', () => {
        const result = newTimeManagementRating({ currentRating: 0, numGames: 0 }, 2000);

        assert.equal(result.currentRating, 2000);
        assert.equal(result.numGames, 1);
    });

    test('stores first game signed area', () => {
        const result = newTimeManagementRating(undefined, 2000, 125);

        assert.equal(result.currentRating, 2000);
        assert.equal(result.numGames, 1);
        assert.equal(result.area, 125);
    });

    test('computes exact running average for initial games (1 / n > alpha)', () => {
        let agg = newTimeManagementRating(undefined, 2000);
        agg = newTimeManagementRating(agg, 2100);
        agg = newTimeManagementRating(agg, 1900);

        assert.equal(agg.numGames, 3);
        assert.equal(agg.currentRating, Math.round((2000 + 2100 + 1900) / 3));
    });

    test('computes exact running average signed area for initial games', () => {
        let agg = newTimeManagementRating(undefined, 2000, 100);
        agg = newTimeManagementRating(agg, 2100, -40);
        agg = newTimeManagementRating(agg, 1900, 30);

        assert.equal(agg.numGames, 3);
        assert.equal(agg.currentRating, Math.round((2000 + 2100 + 1900) / 3));
        assert.closeTo(agg.area ?? 0, 30, 0.000001);
    });

    test('treats missing legacy area as neutral', () => {
        const result = newTimeManagementRating({ currentRating: 2000, numGames: 1 }, 2200);

        assert.equal(result.numGames, 2);
        assert.equal(result.currentRating, 2100);
        assert.equal(result.area, 0);
    });

    test('is provisional for < 10 games', () => {
        let agg = newTimeManagementRating(undefined, 2000);
        for (let i = 1; i < MIN_GAMES_FOR_ELO - 1; i++) {
            agg = newTimeManagementRating(agg, 2000);
        }

        assert.equal(agg.numGames, MIN_GAMES_FOR_ELO - 1);
    });

    test('applies EWMA weight once established', () => {
        // 0.85 * 2000 + 0.15 * 2500 = 2075
        const result = newTimeManagementRating({ currentRating: 2000, numGames: 10 }, 2500);
        assert.equal(result.numGames, 11);
        assert.equal(result.currentRating, Math.round(2000 + EWMA_ALPHA * (2500 - 2000)));
        assert.equal(result.currentRating, 2075);
    });

    test('EWMA moves rating toward recent game ratings over multiple games', () => {
        let agg = { currentRating: 2000, numGames: 10 };
        for (let i = 0; i < 5; i++) {
            agg = newTimeManagementRating(agg, 2500);
        }

        assert.equal(agg.numGames, 15);
        assert.equal(agg.currentRating, 2278);
    });

    test('EWMA lets established rating and direction respond within 6-10 games', () => {
        let agg = { currentRating: 1500, numGames: 20, area: 5000 };
        for (let i = 0; i < 10; i++) {
            agg = newTimeManagementRating(agg, 2500, -2000);
        }

        assert.equal(agg.numGames, 30);
        assert.equal(agg.currentRating, 2304);
        assert.isBelow(agg.area ?? 0, 0);
    });

    test('EWMA adjustment for 200-point gap upward', () => {
        const result = newTimeManagementRating({ currentRating: 2000, numGames: 10 }, 2200);
        assert.equal(result.currentRating, 2030);
    });

    test('EWMA adjustment for 200-point gap downward', () => {
        const result = newTimeManagementRating({ currentRating: 2000, numGames: 10 }, 1800);
        assert.equal(result.currentRating, 1970);
    });

    test('EWMA adjustment for equal ratings', () => {
        const result = newTimeManagementRating({ currentRating: 2000, numGames: 10 }, 2000);
        assert.equal(result.currentRating, 2000);
    });

    test('EWMA adjustment for 500-point gap upward', () => {
        const result = newTimeManagementRating({ currentRating: 1500, numGames: 10 }, 2000);
        assert.equal(result.currentRating, 1575);
    });

    test('EWMA adjustment for 500-point gap downward', () => {
        const result = newTimeManagementRating({ currentRating: 2000, numGames: 10 }, 1500);
        assert.equal(result.currentRating, 1925);
    });
});
