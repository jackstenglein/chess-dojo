import { describe, expect, it } from 'vitest';
import { parseWebsiteTraffic } from './websiteTraffic';

function row(dimensions: string[], metrics: number[]) {
    return {
        dimensionValues: dimensions.map((value) => ({ value })),
        metricValues: metrics.map((value) => ({ value: String(value) })),
    };
}

describe('website traffic snapshot', () => {
    it('joins checkout events by date and channel, keeping separately reported totals', () => {
        expect(
            parseWebsiteTraffic({
                reports: [
                    {
                        rows: [row(['20261128'], [25, 16])],
                        metadata: { timeZone: 'America/Chicago' },
                    },
                    {
                        rows: [
                            row(['20261128', 'Direct'], [10, 8]),
                            row(['20261128', 'Organic Search'], [15, 10]),
                        ],
                    },
                    { rows: [row(['20261128'], [4])] },
                    { rows: [row(['20261128', 'Direct'], [4])] },
                ],
            }),
        ).toEqual({
            timeZone: 'America/Chicago',
            all: [{ date: '2026-11-28', sessions: 25, newUsers: 16, checkoutStarts: 4 }],
            channels: {
                Direct: [{ date: '2026-11-28', sessions: 10, newUsers: 8, checkoutStarts: 4 }],
                'Organic Search': [
                    { date: '2026-11-28', sessions: 15, newUsers: 10, checkoutStarts: 0 },
                ],
            },
        });
    });

    it('rejects truncated data instead of treating excluded rows as zero traffic', () => {
        expect(() => parseWebsiteTraffic({ reports: [{ rowCount: 1 }, {}, {}, {}] })).toThrow(
            'truncated',
        );
    });
});
