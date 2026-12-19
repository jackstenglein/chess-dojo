import { describe, expect, it } from 'vitest';
import { defaultSrsModule, SM2_DEFAULT_EASE, SM2_MIN_EASE } from './index';
import { createSm2Module } from './sm2';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('SM-2 SRS module', () => {
    const srs = createSm2Module();
    const now = new Date('2026-01-01T12:00:00.000Z');

    it('creates cards due immediately with default ease', () => {
        const card = srs.createCard({ pk: 'alice#rep1', fen: START, now });
        expect(card).toMatchObject({
            pk: 'alice#rep1',
            fen: START,
            ease: SM2_DEFAULT_EASE,
            intervalDays: 0,
            dueAt: now.toISOString(),
            reps: 0,
            lapses: 0,
        });
    });

    it('getDue returns only cards due at or before now, soonest first', () => {
        const a = srs.createCard({ pk: 'a', fen: 'a', now });
        const b = {
            ...srs.createCard({ pk: 'b', fen: 'b', now }),
            dueAt: '2026-01-02T12:00:00.000Z',
        };
        const c = {
            ...srs.createCard({ pk: 'c', fen: 'c', now }),
            dueAt: '2025-12-31T12:00:00.000Z',
        };
        expect(srs.getDue([a, b, c], now).map((card) => card.pk)).toEqual(['c', 'a']);
    });

    it('schedules first and second successful reviews at 1 and 6 days', () => {
        const card0 = srs.createCard({ pk: 'a', fen: START, now });
        const card1 = srs.schedule(card0, 4, now);
        expect(card1.reps).toBe(1);
        expect(card1.intervalDays).toBe(1);
        expect(card1.dueAt).toBe('2026-01-02T12:00:00.000Z');

        const card2 = srs.schedule(card1, 5, now);
        expect(card2.reps).toBe(2);
        expect(card2.intervalDays).toBe(6);
        expect(card2.dueAt).toBe('2026-01-07T12:00:00.000Z');
    });

    it('multiplies prior interval by ease on later successful reviews', () => {
        let card = srs.createCard({ pk: 'a', fen: START, now });
        card = srs.schedule(card, 4, now); // reps 1, I=1
        card = srs.schedule(card, 4, now); // reps 2, I=6
        const before = card.intervalDays;
        card = srs.schedule(card, 4, now); // reps 3, I = round(6 * ease)
        expect(card.reps).toBe(3);
        expect(card.intervalDays).toBe(Math.max(1, Math.round(before * card.ease)));
    });

    it('resets reps and increments lapses on failure (quality < 3)', () => {
        let card = srs.createCard({ pk: 'a', fen: START, now });
        card = srs.schedule(card, 5, now);
        card = srs.schedule(card, 5, now);
        const failed = srs.schedule(card, 1, now);
        expect(failed.reps).toBe(0);
        expect(failed.lapses).toBe(1);
        expect(failed.intervalDays).toBe(1);
        expect(failed.dueAt).toBe('2026-01-02T12:00:00.000Z');
    });

    it('never drops ease below the minimum', () => {
        const srsMin = createSm2Module({ defaultEase: SM2_MIN_EASE });
        let card = srsMin.createCard({ pk: 'a', fen: START, now });
        for (let i = 0; i < 10; i++) {
            card = srsMin.schedule(card, 0, now);
        }
        expect(card.ease).toBeGreaterThanOrEqual(SM2_MIN_EASE);
    });

    it('does not mutate the input card', () => {
        const card = srs.createCard({ pk: 'a', fen: START, now });
        const copy = { ...card };
        srs.schedule(card, 5, now);
        expect(card).toEqual(copy);
    });

    it('exports a default module instance', () => {
        expect(defaultSrsModule.createCard({ pk: 'x', fen: START, now }).ease).toBe(
            SM2_DEFAULT_EASE,
        );
    });
});
