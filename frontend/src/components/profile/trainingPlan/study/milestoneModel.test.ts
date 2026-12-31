import { describe, expect, it } from 'vitest';
import { type CanonicalItem, concatBooks, sliceBook, type StudyBook } from './book';
import type { ItemId } from './courseEditor';
import { buildMilestones } from './milestoneModel';

function item(key: string): CanonicalItem {
    return {
        kind: 'canonical',
        id: key as ItemId,
        key,
        name: key,
        pgn: '',
        plan: { mode: 'read', side: 'white' },
        allowExport: false,
    };
}

const first = item('one');
const second = item('two');
const third = {
    ...item('three'),
    milestone: { description: 'Describe the game', tasks: 'Replay it' },
};
const sections: StudyBook = {
    title: 'Section course',
    skipped: 0,
    chapters: [
        {
            name: 'Planning',
            items: [first, second],
            milestones: {
                mode: 'section',
                id: 'planning',
                text: { description: 'Find a plan', tasks: 'Write it down' },
            },
        },
    ],
};
const chapters: StudyBook = {
    title: 'Game course',
    skipped: 0,
    chapters: [{ name: 'Games', items: [third], milestones: { mode: 'chapter' } }],
};
const legacy: StudyBook = {
    title: 'Old course',
    skipped: 0,
    chapters: [{ name: 'Other', items: [item('other')] }],
};
const combined = concatBooks('Two courses', [sections, chapters]);

describe('the milestone path of a task', () => {
    it("uses each material's unit and author text and tracks out-of-order marks", () => {
        const model = buildMilestones(combined, new Set(['two', 'three', 'unknown']));
        expect(model).toMatchObject({
            current: 0,
            completed: 1,
            next: first,
            milestones: [
                {
                    title: 'Planning',
                    items: [first, second],
                    done: 1,
                    next: first,
                    description: 'Find a plan',
                    tasks: 'Write it down',
                },
                {
                    title: 'three',
                    items: [third],
                    done: 1,
                    description: 'Describe the game',
                    tasks: 'Replay it',
                },
            ],
        });
        const complete = buildMilestones(combined, new Set(['one', 'two', 'three']));
        expect(complete).toMatchObject({ current: -1, completed: 2 });
        expect(complete?.next).toBeUndefined();
    });

    it('counts only the cohort slice and returns no path if all enabled material is outside it', () => {
        const partial = buildMilestones(sliceBook(combined, [first]), new Set(['one', 'two']));
        expect(partial).toMatchObject({ completed: 1, milestones: [{ items: [first], done: 1 }] });
        const mixed = concatBooks('Mixed task', [legacy, combined]);
        expect(
            buildMilestones(sliceBook(mixed, legacy.chapters[0].items), new Set()),
        ).toBeUndefined();
    });

    it('shows titles, text and chapters without assigning progress on a direct visit', () => {
        const path = buildMilestones(sections);
        expect(path?.milestones[0]).toMatchObject({ title: 'Planning', items: [first, second] });
        expect(path?.completed).toBeUndefined();
        expect(path?.milestones[0].done).toBeUndefined();
        expect(path?.current).toBe(-1);
        expect(path?.next).toBeUndefined();
    });
});
