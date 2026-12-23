import { Course, CourseModuleType, CourseType } from '@/database/course';
import { expect, it } from 'vitest';
import { availableStudyModes, courseBook } from './book';
import { modeException } from './courseContents';
import { adopt, applyOp, readCourse } from './courseEditor/courseDoc';

it('keeps progress keys and item overrides when a chapter with inherited modes changes order', () => {
    const source = {
        name: 'Training',
        id: 'modes-test',
        type: CourseType.Study,
        defaultMode: 'read',
        offeredModes: ['read', 'solve'],
        chapters: ['First', 'Second'].map((name, i) => ({
            name,
            modules: [
                {
                    id: 'm' + String(i),
                    type: CourseModuleType.PgnViewer,
                    pgns: [
                        '[Event "One"]\n\n1. e4 *',
                        '[StudyMode "lesson"]\n[StudyOfferedModes "own"]\n\n1. c4 *',
                        '[StudyAllowedModes "read,solve,memorize,lesson,book"]\n\n1. d4 *',
                    ],
                },
            ],
        })),
    } as unknown as Course;
    const original = readCourse(source);
    const [first, second] = original.sections;
    const edit = applyOp(adopt(source), {
        type: 'setSectionSettings',
        section: second.id,
        settings: { defaultMode: 'book', offeredModes: [], description: 'Endings & "shortcuts"' },
    });
    if (!edit.ok) throw new Error(edit.error.kind);
    const move = applyOp(edit.course, {
        type: 'moveSection',
        section: second.id,
        before: first.id,
    });
    if (!move.ok) throw new Error(move.error.kind);
    const stored = JSON.parse(JSON.stringify(move.course)) as Course;
    const book = courseBook(stored);
    const [a, b] = book.chapters;
    expect(a.name).toBe('Second');
    expect(modeException(a.items[0], 'read')).toBeUndefined();
    expect(modeException(a.items[1], 'read')).toBe('lesson');
    expect(a.items.map((i) => i.key)).toEqual(second.items.map((i) => i.key));
    expect(b.items.map((i) => i.key)).toEqual(first.items.map((i) => i.key));
    expect(a.items.map((i) => availableStudyModes(i))).toEqual([
        ['book'],
        ['lesson'],
        ['read', 'solve', 'memorize', 'lesson', 'book'],
    ]);
    expect(availableStudyModes(b.items[0])).toEqual(['read', 'solve']);
    expect(readCourse(stored).sections[0].description).toBe('Endings & "shortcuts"');
    expect(JSON.stringify(book.chapters.flatMap((c) => c.items))).not.toContain(
        'StudySectionSettings',
    );
});
