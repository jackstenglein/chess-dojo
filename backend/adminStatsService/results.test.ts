import { describe, expect, it } from 'vitest';
import { SubscriptionHistory } from './lifetime';
import { forgerSetCompletedAt, ResultsBuilder } from './results';
import { toEpochDay } from './usage';

const now = new Date('2026-03-10T12:00:00Z');
const history: SubscriptionHistory = {
    periods: new Map([
        [
            'ann',
            [
                { start: toEpochDay('2026-03-01'), end: toEpochDay('2026-03-05'), tier: 'BASIC' },
                {
                    start: toEpochDay('2026-03-06'),
                    end: toEpochDay('2026-03-10'),
                    tier: 'GAME_REVIEW',
                },
            ],
        ],
    ]),
    starts: [],
    sources: { stripe: 1, estimated: 0, unknown: 0 },
};
const units = new Map([['pages-task', 'Pages']]);
const at = (results: { firstDay: string }, day: string) =>
    toEpochDay(day) - toEpochDay(results.firstDay);

describe('ResultsBuilder', () => {
    it('counts time, tasks and units by the tier subscribed to that day', () => {
        const builder = new ResultsBuilder(history, units, now);
        builder.add({
            owner: 'ann',
            requirementId: 'pages-task',
            requirementCategory: 'Tactics',
            date: '2026-03-02',
            minutesSpent: 30,
            previousCount: 0,
            newCount: 10,
            totalCount: 10,
        });
        builder.add({
            owner: 'ann',
            requirementId: 'pages-task',
            requirementCategory: 'Tactics',
            date: '2026-03-07',
            minutesSpent: 15,
            previousCount: 10,
            newCount: 14,
            totalCount: 20,
        });
        builder.add({ owner: 'ann', requirementId: 'Graduation', date: '2026-03-08' });
        const results = builder.build();

        expect(results.firstDay).toBe('2026-03-02');
        expect(results.days).toBe(9);
        expect(results.minutes.BASIC[at(results, '2026-03-02')]).toBe(30);
        expect(results.minutes.GAME_REVIEW[at(results, '2026-03-07')]).toBe(15);
        expect(results.tasksCompleted.BASIC[at(results, '2026-03-02')]).toBe(1);
        expect(results.tasksCompleted.GAME_REVIEW.every((v) => v === 0)).toBe(true);
        expect(results.graduations.GAME_REVIEW[at(results, '2026-03-08')]).toBe(1);
        expect(results.units.Pages[at(results, '2026-03-02')]).toBe(10);
        expect(results.units.Pages[at(results, '2026-03-07')]).toBe(4);
        expect(results.categoryMinutes.paid.Tactics[at(results, '2026-03-07')]).toBe(15);
    });

    it('keeps time by category for members who are not subscribed, and nothing else', () => {
        const builder = new ResultsBuilder(history, units, now);
        builder.add({
            owner: 'bob',
            requirementId: 'pages-task',
            requirementCategory: 'Made up',
            date: '2026-03-03',
            minutesSpent: 20,
            previousCount: 0,
            newCount: 5,
            totalCount: 5,
        });
        const results = builder.build();
        expect(results.categoryMinutes.free.Other[at(results, '2026-03-03')]).toBe(20);
        expect(results.categoryMinutes.paid).toEqual({});
        expect(results.units).toEqual({});
        expect(results.minutes.BASIC.every((v) => v === 0)).toBe(true);
    });

    it('counts no more than three passes through a task for a member', () => {
        const builder = new ResultsBuilder(history, units, now, new Map([['pages-task', 100]]));
        const log = (date: string, newCount: number) =>
            builder.add({
                owner: 'ann',
                requirementId: 'pages-task',
                date,
                previousCount: 0,
                newCount,
            });
        log('2026-03-04', 100);
        log('2026-03-02', 100);
        log('2026-03-06', 100);
        log('2026-03-08', 100);
        log('2026-03-09', 100);
        const pages = builder.build().units.Pages;
        expect(pages.reduce((a, b) => a + b, 0)).toBe(300);
        expect(pages[at({ firstDay: '2026-03-02' }, '2026-03-06')]).toBe(100);
        expect(pages[at({ firstDay: '2026-03-02' }, '2026-03-08')]).toBe(0);
    });

    it('counts no more than a day for one entry', () => {
        const builder = new ResultsBuilder(history, units, now);
        builder.add({
            owner: 'bob',
            requirementId: 'x',
            requirementCategory: 'Non-Dojo',
            date: '2026-03-03',
            minutesSpent: 1_000_000,
        });
        expect(builder.build().categoryMinutes.free['Non-Dojo'][0]).toBe(1440);
    });

    it('leaves the units of custom tasks out and caps progress at the size of the task', () => {
        const builder = new ResultsBuilder(history, units, now);
        builder.add({
            owner: 'ann',
            requirementId: 'pages-task',
            isCustomRequirement: true,
            date: '2026-03-02',
            previousCount: 0,
            newCount: 9,
        });
        builder.add({
            owner: 'ann',
            requirementId: 'pages-task',
            date: '2026-03-02',
            previousCount: 0,
            newCount: 5000,
            totalCount: 100,
        });
        expect(builder.build().units.Pages).toEqual([100, 0, 0, 0, 0, 0, 0, 0, 0]);
    });

    it('counts each rating change on its day, from the rating held when subscribing', () => {
        const builder = new ResultsBuilder(history, units, now);
        builder.addRatings({
            username: 'ann',
            ratingHistories: {
                FIDE: [
                    { date: '2026-02-01T00:00:00Z', rating: 1500 },
                    { date: '2026-03-03T00:00:00Z', rating: 1540 },
                    { date: '2026-03-08T00:00:00Z', rating: 1520 },
                    { date: '2026-04-01T00:00:00Z', rating: 1900 },
                ],
            },
        } as never);
        const results = builder.build();
        expect(results.ratingPoints.BASIC[at(results, '2026-03-03')]).toBe(40);
        expect(results.ratingPoints.GAME_REVIEW[at(results, '2026-03-08')]).toBe(-20);
        expect(results.ratingBySystem.FIDE.reduce((a, b) => a + b, 0)).toBe(20);
        expect(results.ratingMembers).toBe(1);
    });

    it('counts tactics attempts as paid or free by the day they were made', () => {
        const builder = new ResultsBuilder(history, units, now);
        builder.addTactic('rush', 'ann', '2026-03-04T10:00:00Z', 90);
        builder.addTactic('forger', 'ann', '2026-03-04T11:00:00Z', 30);
        builder.addTactic('forger', 'ann', '2026-03-04T11:01:00Z', 999_999);
        const timing = {
            end: Date.parse('2026-03-04T11:02:00Z'),
            puzzleMs: new Array(10).fill(1000),
        };
        const completion = forgerSetCompletedAt(['theme', 0, 1000, 8, 1, timing]);
        expect(completion).toBe('2026-03-04T11:02:00.000Z');
        expect(
            forgerSetCompletedAt(['theme', 0, 1000, 8, 1, { ...timing, puzzleMs: [1000] }]),
        ).toBeUndefined();
        builder.addForgerSet('ann', completion!);
        builder.addTactic('rush', 'ann', '2026-02-20T10:00:00Z');
        builder.addTactic('checkmate', 'bob', '2026-03-04T10:00:00Z');
        builder.addTactic('checkmate', 'bob', 'not a date');
        const results = builder.build();
        expect(results.firstDay).toBe('2026-02-20');
        expect(results.tactics.rush.paid[at(results, '2026-03-04')]).toBe(1);
        expect(results.tactics.rush.free[0]).toBe(1);
        expect(results.tactics.checkmate.free[at(results, '2026-03-04')]).toBe(1);
        expect(results.tactics.checkmate.paid.every((v) => v === 0)).toBe(true);
        expect(results.forgerCountUnit).toBe('sets');
        expect(results.tactics.forger.paid[at(results, '2026-03-04')]).toBe(1);
        expect(results.tacticsMinutes?.rush.paid[at(results, '2026-03-04')]).toBe(1.5);
        // One attempt counts for two hours at most.
        expect(results.tacticsMinutes?.forger.paid[at(results, '2026-03-04')]).toBe(120.5);
    });

    it('counts Vision Trainer puzzles, runs and time', () => {
        const builder = new ResultsBuilder(history, units, now);
        const event = { username: 'ann', at: '2026-03-04T10:00:00Z' };
        builder.addVision({ ...event, type: 'open' });
        builder.addVision({ ...event, type: 'drill' });
        builder.addVision({ ...event, type: 'run' });
        builder.addVision({ ...event, type: 'time', ms: 30_000 });
        builder.addVision({ ...event, type: 'time', ms: 60_000 });
        builder.addVision({ ...event, username: 'bob', type: 'puzzle', ms: 9000 });
        builder.addVision({ ...event, at: 'not a date', type: 'run' });
        const results = builder.build();
        const day = at(results, '2026-03-04');

        expect(results.tactics.vision.paid[day]).toBe(1);
        expect(results.tactics.vision.free[day]).toBe(1);
        expect(results.tacticsMinutes?.vision.paid[day]).toBe(1.5);
        // A puzzle's own time is already in the time events.
        expect(results.tacticsMinutes?.vision.free[day]).toBe(0);
    });
});
