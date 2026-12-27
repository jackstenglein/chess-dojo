import { describe, expect, it } from 'vitest';
import { categoryRows, monthRows, taskRows } from './barRows';
import { DOJO } from './wrapped/tokens';

const total = { value: 0, percentile: 0, cohortPercentile: 0 };
const plain = (value: number) => String(value);

describe('barRows', () => {
    it('lists twelve months and marks the biggest one', () => {
        const rows = monthRows({ total, byPeriod: { '03': 5, '07': 9 } }, plain);
        expect(rows).toHaveLength(12);
        expect(rows[2]).toMatchObject({ label: 'Mar', text: '5' });
        expect(rows.filter((row) => row.parts[0].color === DOJO.orange)).toEqual([rows[6]]);
    });

    it('marks no month in an empty year', () => {
        const rows = monthRows({ total }, plain);
        expect(rows.every((row) => row.parts[0].color === DOJO.outline)).toBe(true);
    });

    it('keeps the ten biggest tasks and drops the empty ones', () => {
        const byTask = Object.fromEntries(
            Array.from({ length: 14 }, (_, index) => [`Task ${index}`, index]),
        );
        const rows = taskRows({ total, byTask }, plain);
        expect(rows).toHaveLength(10);
        expect(rows[0].label).toBe('Task 13');
        expect(taskRows({ total, byTask: { Read: 0 } }, plain)).toEqual([]);
        expect(taskRows({ total }, plain)).toEqual([]);
    });

    it('adds Non-Dojo work only when asked', () => {
        const data = { total, byCategory: { Tactics: 30, 'Non-Dojo': 12 } };
        expect(categoryRows(data, plain).some((row) => row.label === 'Non-Dojo')).toBe(false);
        expect(categoryRows(data, plain, true).at(-1)).toMatchObject({
            label: 'Non-Dojo',
            text: '12',
        });
    });
});
