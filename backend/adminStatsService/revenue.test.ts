import { describe, expect, it } from 'vitest';
import { dailyRevenue, mergeRevenue, REVENUE_REFRESH_DAYS, revenueReadFrom } from './revenue';

const now = new Date('2026-12-10T12:00:00Z');
const at = (date: string) => Date.parse(`${date}T15:00:00Z`) / 1000;

describe('revenue', () => {
    it('reads every invoice on the first build, then only the last days', () => {
        expect(revenueReadFrom(undefined, now)).toBe(0);
        const from = revenueReadFrom({ through: '2026-12-09', cents: {} }, now);
        expect(from).toBe(Date.parse('2026-12-10T00:00:00Z') / 1000 - REVENUE_REFRESH_DAYS * 86400);
    });

    it('adds up US dollar invoices by the day they were made', () => {
        const saved = mergeRevenue(
            undefined,
            [
                { created: at('2026-12-01'), amountPaid: 1500, currency: 'usd' },
                { created: at('2026-12-01'), amountPaid: 2000, currency: 'usd' },
                { created: at('2026-12-02'), amountPaid: 900, currency: 'eur' },
                { created: at('2026-12-03'), amountPaid: 0, currency: 'usd' },
            ],
            0,
            now,
        );
        expect(saved).toEqual({ through: '2026-12-10', cents: { '2026-12-01': 3500 } });
        expect(dailyRevenue(saved, '2026-11-30', 3)).toEqual([0, 35, 0]);
    });

    it('keeps older days and replaces the days read again', () => {
        const before = { through: '2026-12-09', cents: { '2026-01-05': 700, '2026-12-08': 100 } };
        const from = revenueReadFrom(before, now);
        const saved = mergeRevenue(
            before,
            [{ created: at('2026-12-08'), amountPaid: 2500, currency: 'usd' }],
            from,
            now,
        );
        expect(saved.cents).toEqual({ '2026-01-05': 700, '2026-12-08': 2500 });
    });
});
