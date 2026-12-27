import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { puzzleCategory } from './puzzleCategory';

describe('puzzleCategory', () => {
    it('has a plain category for every positional theme in the pool', () => {
        const file = resolve(process.cwd(), '../backend/dojoDrillsService/dailyMixPool.json');
        const pool = JSON.parse(readFileSync(file, 'utf8')) as Record<
            string,
            { positional: string[][] }
        >;
        const themes = new Set(Object.values(pool).flatMap((l) => l.positional.map((r) => r[5])));
        const missing = [...themes].filter(
            (theme) => !puzzleCategory({ kind: 'positional', theme }),
        );
        expect(themes.size).toBeGreaterThan(0);
        expect(missing).toEqual([]);
    });

    it('keeps tactical themes, and leaves out positional ones it does not know', () => {
        expect(puzzleCategory({ kind: 'tactical', theme: 'Fork' })).toBe('Fork');
        expect(puzzleCategory({ kind: 'positional', theme: 'Fork' })).toBeUndefined();
    });
});
