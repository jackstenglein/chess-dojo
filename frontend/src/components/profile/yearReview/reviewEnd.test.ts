import { describe, expect, it } from 'vitest';
import { heatmapMaxDate, ratingEndLabel, readReviewEndDate } from './reviewEnd';

const heatmapKnown = {
    '2025': '2025-12-31',
    '2024': '2024-12-22',
    '2023': '2024-12-25',
};

const ratingKnown = {
    '2025': 'Dec 31, 2025',
    '2024': 'Dec 23, 2024',
    '2023': 'Dec 25, 2023',
};

describe('review end date', () => {
    it('reads a stored end date and ignores anything else', () => {
        expect(readReviewEndDate({ endDate: ' 2026-12-20 ' })).toBe('2026-12-20');
        expect(readReviewEndDate({ endDate: '   ' })).toBeNull();
        expect(readReviewEndDate({ endDate: 12 })).toBeNull();
        expect(readReviewEndDate({})).toBeNull();
    });

    it('uses the map, then December 31, and prefers a stored end date for the heatmap', () => {
        expect(heatmapMaxDate('2025', heatmapKnown, {})).toBe('2025-12-31');
        expect(heatmapMaxDate('2024', heatmapKnown, {})).toBe('2024-12-22');
        expect(heatmapMaxDate('2027', heatmapKnown, {})).toBe('2027-12-31');
        expect(heatmapMaxDate('2027', heatmapKnown, { endDate: '2027-12-20' })).toBe('2027-12-20');
    });

    it('labels a known year from the map and an unknown year as the end of that year', () => {
        expect(ratingEndLabel('2025', ratingKnown, null, 'End of 2025', 'en')).toBe('Dec 31, 2025');
        expect(ratingEndLabel('2027', ratingKnown, null, 'End of 2027', 'en')).toBe('End of 2027');
    });

    it('prefers a stored end date and does not invent one when the value is not a day', () => {
        expect(ratingEndLabel('2027', ratingKnown, '2027-12-20', 'End of 2027', 'en-US')).toBe(
            'Dec 20, 2027',
        );
        expect(
            ratingEndLabel('2027', ratingKnown, 'after the calculation', 'End of 2027', 'en'),
        ).toBe('after the calculation');
        expect(ratingEndLabel('2027', ratingKnown, '2027-02-31', 'End of 2027', 'en')).toBe(
            '2027-02-31',
        );
    });
});
