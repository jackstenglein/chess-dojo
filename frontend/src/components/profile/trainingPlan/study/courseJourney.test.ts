import { CourseType } from '@/database/course';
import { describe, expect, it } from 'vitest';
import type { CanonicalItem, StudyBook } from './book';
import { journeyStages } from './courseJourney';

function game(i: number): CanonicalItem {
    return { kind: 'canonical', key: String(i), name: 'Game ' + String(i) } as CanonicalItem;
}
describe('visible course stages', () => {
    it('retains every game in order across a 69-section, five-part collection', () => {
        const sections = Array.from({ length: 69 }, (_, i) => ({
            name: 'Exercise set ' + String(i + 1),
            course: { id: String(Math.floor(i / 14) + 1), type: CourseType.Study, owner: 'dojo' },
            items: Array.from({ length: i === 68 ? 12 : 50 }, (_, k) => game(i * 50 + k + 1)),
        }));
        const book: StudyBook = { title: 'Polgar', skipped: 0, chapters: sections };
        const stages = journeyStages(book, undefined, book.title);
        expect(stages).toHaveLength(69);
        const keys = stages.flatMap((stage) => stage.items.map((item) => item.key));
        expect(new Set(keys).size).toBe(3412);
        expect(keys).toEqual(sections.flatMap((section) => section.items.map((item) => item.key)));
    });

    it('preserves chapter order across milestones, single chapters and named sections', () => {
        const items = Array.from({ length: 14 }, (_, i) => game(i + 1));
        const book: StudyBook = {
            title: 'Course',
            skipped: 0,
            chapters: [
                { name: 'Authored', milestones: { mode: 'chapter' }, items: items.slice(0, 1) },
                ...items.slice(1, 12).map((item) => ({ name: item.name, items: [item] })),
                { name: 'King endings', items: items.slice(12) },
            ],
        };
        const stages = journeyStages(book, undefined, book.title);
        expect(stages.map(({ type, title, items: chapters }) => [type, title, chapters])).toEqual([
            ['milestone', items[0].name, items.slice(0, 1)],
            ...items.slice(1, 12).map((item) => ['section', item.name, [item]]),
            ['section', 'King endings', items.slice(12)],
        ]);
    });
});
