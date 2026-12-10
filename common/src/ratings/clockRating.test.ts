import { assert, describe, test } from 'vitest';
import {
    ClockDatum,
    calculateTimeRating,
    getPerfectLineSeconds,
    getTimeRatingMaxMove,
} from './clockRating';

const twoTimeControls = [{ seconds: 5400, moves: 40 }, { seconds: 1800 }];

describe('getPerfectLineSeconds', () => {
    test('preserves the original single-control curve with no-increment end buffer', () => {
        assert.equal(getPerfectLineSeconds([{ seconds: 5400 }], 5), 5400);
        assert.equal(getPerfectLineSeconds([{ seconds: 5400 }], 40), 552);
        assert.equal(getPerfectLineSeconds([{ seconds: 5400 }], 50), 300);
        assert.throws(() => getPerfectLineSeconds([{ seconds: 5400 }], 51));
    });

    test('preserves the original curve before the second control', () => {
        assert.equal(getPerfectLineSeconds(twoTimeControls, 39), 605);
    });

    test('starts a fresh 50-move curve with remaining and added time', () => {
        assert.equal(getPerfectLineSeconds(twoTimeControls, 40), 2352);
        assert.equal(getPerfectLineSeconds(twoTimeControls, 50), 1613);
        assert.equal(getPerfectLineSeconds(twoTimeControls, 65), 813);
        assert.equal(getPerfectLineSeconds(twoTimeControls, 90), 300);
        assert.throws(() => getPerfectLineSeconds(twoTimeControls, 91));
    });

    test('uses cumulative move counts for later controls', () => {
        const timeControls = [
            { seconds: 5400, moves: 40 },
            { seconds: 1800, moves: 20 },
            { seconds: 900 },
        ];
        assert.equal(getPerfectLineSeconds(timeControls, 60), 1939);
        assert.equal(getPerfectLineSeconds(timeControls, 110), 300);
        assert.throws(() => getPerfectLineSeconds(timeControls, 111));
    });

    test('does not grow the old curve when the next control starts after move 50', () => {
        const timeControls = [{ seconds: 5400, moves: 60 }, { seconds: 1800 }];
        assert.equal(getPerfectLineSeconds(timeControls, 55), 300);
        assert.equal(getPerfectLineSeconds(timeControls, 60), 2100);
        assert.equal(getPerfectLineSeconds(timeControls, 110), 300);
    });

    test('does not activate later controls without a preceding move count', () => {
        const timeControls = [{ seconds: 5400 }, { seconds: 1800 }];
        assert.equal(getPerfectLineSeconds(timeControls, 50), 300);
        assert.throws(() => getPerfectLineSeconds(timeControls, 51));
    });

    test('scales end-of-curve buffer based on increment', () => {
        assert.equal(getPerfectLineSeconds([{ seconds: 1800, increment: 0 }], 50), 300);
        assert.equal(getPerfectLineSeconds([{ seconds: 1800, increment: 5 }], 50), 240);
        assert.equal(getPerfectLineSeconds([{ seconds: 1800, increment: 10 }], 50), 180);
        assert.equal(getPerfectLineSeconds([{ seconds: 1800, increment: 15 }], 50), 120);
        assert.equal(getPerfectLineSeconds([{ seconds: 1800, increment: 30 }], 50), 120);
    });

    test('raises the middlegame curve when increment is present', () => {
        const noInc = [{ seconds: 1800 }];
        const withInc = [{ seconds: 1800, increment: 30 }];

        assert.equal(getPerfectLineSeconds(withInc, 5), 1800);
        assert.isAbove(getPerfectLineSeconds(withInc, 15), getPerfectLineSeconds(noInc, 15));
        assert.isAbove(getPerfectLineSeconds(withInc, 25), getPerfectLineSeconds(noInc, 25));
        assert.equal(getPerfectLineSeconds(withInc, 50), 120);
    });
});

describe('getTimeRatingMaxMove', () => {
    test('keeps the single-control cutoff and extends later controls', () => {
        assert.equal(getTimeRatingMaxMove([{ seconds: 5400 }]), 50);
        assert.equal(getTimeRatingMaxMove([{ seconds: 5400, moves: 40 }]), 50);
        assert.equal(getTimeRatingMaxMove(twoTimeControls), 90);
        assert.equal(
            getTimeRatingMaxMove([
                { seconds: 5400, moves: 40 },
                { seconds: 1800, moves: 20 },
                { seconds: 900 },
            ]),
            110,
        );
        assert.equal(getTimeRatingMaxMove([{ seconds: 5400 }, { seconds: 1800 }]), 50);
    });
});

describe('calculateTimeRating', () => {
    const idealTwoControlClock: ClockDatum[] = Array.from({ length: 91 }, (_, move) => {
        const initialCoefficient = (5400 - 300) / 45 ** 2;
        const secondStartSeconds = initialCoefficient * 10 ** 2 + 300 + 1800;
        return {
            seconds: Math.round(
                move < 5
                    ? 5400
                    : move < 40
                      ? initialCoefficient * (50 - move) ** 2 + 300
                      : ((secondStartSeconds - 300) / 50 ** 2) * (90 - move) ** 2 + 300,
            ),
        };
    });

    test('gives the ideal two-control clock the maximum rating', () => {
        assert.deepEqual(calculateTimeRating(twoTimeControls, idealTwoControlClock), {
            rating: 3000,
            area: 0,
        });
    });

    test('includes clock deviations after move 50 in the rating', () => {
        const changedClock = idealTwoControlClock.map((datum, move) => ({
            seconds: datum.seconds + (move >= 60 ? 600 : 0),
        }));
        const ideal = calculateTimeRating(twoTimeControls, idealTwoControlClock);
        const changed = calculateTimeRating(twoTimeControls, changedClock);
        assert.isDefined(ideal);
        assert.isDefined(changed);
        assert.isBelow(changed.rating, ideal.rating);
        assert.isAbove(changed.area, 0);
    });

    test.each([
        { name: 'single control', timeControls: [{ seconds: 5400 }], maxMove: 50 },
        { name: 'second control', timeControls: twoTimeControls, maxMove: 90 },
    ])('includes the final plotted move for $name', ({ timeControls, maxMove }) => {
        const idealClock = Array.from({ length: maxMove + 1 }, (_, move) => ({
            seconds: move < 5 ? 5400 : getPerfectLineSeconds(timeControls, move),
        }));
        const changedClock = idealClock.map((datum, move) => ({
            seconds: datum.seconds + (move === maxMove ? 600 : 0),
        }));
        const ideal = calculateTimeRating(timeControls, idealClock);
        const changed = calculateTimeRating(timeControls, changedClock);
        assert.isDefined(ideal);
        assert.isDefined(changed);
        assert.isBelow(changed.rating, ideal.rating);
        assert.equal(changed.area, 300);
        assert.deepEqual(
            calculateTimeRating(timeControls, [...changedClock, { seconds: 99999 }]),
            changed,
        );
    });

    test('includes the last played move when the game ends before the cutoff', () => {
        const idealClock = idealTwoControlClock.slice(0, 26);
        const changedClock = idealClock.map((datum, move) => ({
            seconds: datum.seconds + (move === 25 ? 600 : 0),
        }));
        const ideal = calculateTimeRating(twoTimeControls, idealClock);
        const changed = calculateTimeRating(twoTimeControls, changedClock);
        assert.isDefined(ideal);
        assert.isDefined(changed);
        assert.isBelow(changed.rating, ideal.rating);
        assert.equal(changed.area, 300);
    });

    test('includes added time in the zero-rating baseline', () => {
        const unusedClock = Array.from({ length: 91 }, (_, move) => ({
            seconds: 5400 + (move >= 40 ? 1800 : 0),
        }));
        assert.equal(calculateTimeRating(twoTimeControls, unusedClock)?.rating, 0);
    });

    test('includes accumulated increment in the zero-rating baseline', () => {
        const timeControls = [
            { seconds: 5400, moves: 40, increment: 30 },
            { seconds: 1800, increment: 30 },
        ];
        const unusedClock = Array.from({ length: 91 }, (_, move) => ({
            seconds: 5400 + move * 30 + (move >= 40 ? 1800 : 0),
        }));
        assert.equal(calculateTimeRating(timeControls, unusedClock)?.rating, 0);
    });

    test('returns undefined for too few moves', () => {
        const timeControls = [{ seconds: 5400 }];
        const dataset: ClockDatum[] = [{ seconds: 5400 }, { seconds: 5380 }, { seconds: 5360 }];
        const result = calculateTimeRating(timeControls, dataset);
        assert.isUndefined(result, 'should return undefined for < 5 moves');
    });

    test('returns undefined for exactly MIN_MOVES moves', () => {
        const timeControls = [{ seconds: 5400 }];
        const dataset: ClockDatum[] = [
            { seconds: 5400 },
            { seconds: 5380 },
            { seconds: 5360 },
            { seconds: 5340 },
            { seconds: 5320 },
        ];
        const result = calculateTimeRating(timeControls, dataset);
        assert.isUndefined(result, 'should return undefined for exactly 5 moves');
    });

    test('returns undefined for short time control', () => {
        const timeControls = [{ seconds: 300 }]; // 5 min blitz
        const dataset: ClockDatum[] = Array.from({ length: 20 }, (_, i) => ({
            seconds: 300 - i * 10,
        }));
        const result = calculateTimeRating(timeControls, dataset);
        assert.isUndefined(result, 'should return undefined for time control < 30 min');
    });

    test('returns exact rating for steady 90-min game', () => {
        const timeControls = [{ seconds: 5400 }]; // 90 min
        // Simulate steady clock usage over 25 moves
        const dataset: ClockDatum[] = Array.from({ length: 26 }, (_, i) => ({
            seconds: 5400 - i * 180,
        }));
        const result = calculateTimeRating(timeControls, dataset);

        assert.isDefined(result);
        // Steady 180s/move usage over 25 moves with 90+0 time control -> rating 1804, area -15394
        assert.equal(result?.rating, 1804);
        assert.equal(result?.area, -15394);
    });
});
