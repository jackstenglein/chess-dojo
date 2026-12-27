import { RequirementCategory, ScoreboardDisplay, type Requirement } from '@/database/requirement';
import { describe, expect, it } from 'vitest';
import { buildOpeningProgressUpdate } from './openingProgress';

const cohort = '1500-1600';

function requirement(overrides: Partial<Requirement>): Requirement {
    return {
        id: 'req',
        category: RequirementCategory.Opening,
        name: 'Task',
        scoreboardDisplay: ScoreboardDisplay.Minutes,
        counts: { [cohort]: 1000 },
        numberOfCohorts: 4,
        startCount: 0,
        ...overrides,
    } as Requirement;
}

describe('buildOpeningProgressUpdate', () => {
    it('counts total minutes for a minutes task, from the cohort’s time so far', () => {
        const progress = {
            requirementId: 'req',
            counts: { [cohort]: 40 },
            minutesSpent: { [cohort]: 40, '1400-1500': 100 },
            updatedAt: '',
        };
        const update = buildOpeningProgressUpdate({
            cohort,
            requirement: requirement({}),
            progress,
            minutes: 12,
            notes: 'Drill',
        });
        expect(update).toEqual({
            cohort,
            requirementId: 'req',
            previousCount: 40,
            newCount: 52,
            incrementalMinutesSpent: 12,
            date: null,
            notes: 'Drill',
        });
    });

    it('starts from zero without progress', () => {
        const update = buildOpeningProgressUpdate({
            cohort,
            requirement: requirement({}),
            minutes: 5,
            notes: '',
        });
        expect(update).toMatchObject({ previousCount: 0, newCount: 5, incrementalMinutesSpent: 5 });
    });

    it('moves a count task up by the increment and logs the minutes separately', () => {
        const progress = {
            requirementId: 'req',
            counts: { [cohort]: 10 },
            minutesSpent: { [cohort]: 30 },
            updatedAt: '',
        };
        const update = buildOpeningProgressUpdate({
            cohort,
            requirement: requirement({ scoreboardDisplay: ScoreboardDisplay.ProgressBar }),
            progress,
            minutes: 7,
            countIncrement: 3,
            notes: '',
        });
        expect(update).toMatchObject({
            previousCount: 10,
            newCount: 13,
            incrementalMinutesSpent: 7,
        });
    });

    it('leaves a count task’s count alone when there is no increment', () => {
        const update = buildOpeningProgressUpdate({
            cohort,
            requirement: requirement({ scoreboardDisplay: ScoreboardDisplay.ProgressBar }),
            minutes: 7,
            notes: '',
        });
        expect(update).toMatchObject({ previousCount: 0, newCount: 0, incrementalMinutesSpent: 7 });
    });
});
