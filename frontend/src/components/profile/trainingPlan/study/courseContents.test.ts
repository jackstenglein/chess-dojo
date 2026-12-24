import { describe, expect, it } from 'vitest';
import { courseBook, type StudyItem } from './book';
import { chapterDetail, contentsParts, modeException } from './courseContents';
import { cohortCourse, polgarPart1, polgarPart2 } from './overviewFixtures';

describe('course contents', () => {
    it('groups adjacent one-game chapters in their original order', () => {
        const book = courseBook(cohortCourse);
        const [part] = contentsParts(book);
        expect(part.groups).toHaveLength(1);
        expect(part.groups[0].items).toEqual(book.chapters.flatMap((c) => c.items));
        expect(part.groups[0].first).toBe(1);
    });

    it('keeps a named single-game section separate from the legacy game list', () => {
        const book = courseBook(cohortCourse);
        const section = { ...book.chapters[0], name: 'Calculation practice' };
        const [part] = contentsParts({ ...book, chapters: [section, ...book.chapters.slice(1)] });
        expect(part.groups.map((g) => g.name)).toEqual(['Calculation practice', undefined]);
        expect(part.groups.map((g) => g.items.length)).toEqual([1, 5]);
    });

    it('numbers chapters across all parts of a workbook', () => {
        const a = courseBook(polgarPart1);
        const b = courseBook(polgarPart2);
        const parts = contentsParts({ ...a, chapters: [...a.chapters, ...b.chapters] });
        expect(parts.map((p) => p.courseId)).toEqual([polgarPart1.id, polgarPart2.id]);
        expect(parts[1].groups[0].first).toBe(a.chapters[0].items.length + 1);
        expect(parts[1].groups[0].name).toBe(b.chapters[0].name);
    });
});

const item = (
    key: string,
    tags: string,
    mode: 'read' | 'solve' | 'lesson' | 'book' = 'read',
): StudyItem => {
    const base = courseBook(cohortCourse).chapters[0].items[0];
    if (base.kind !== 'canonical') throw new Error('Missing test course item');
    return {
        ...base,
        key,
        name: 'Steinitz–Zukertort 1872',
        plan: { mode, side: 'white' },
        allowExport: true,
        pgn: tags + '\n\n1. e4 e5 *',
    };
};
const round = (n: string) => 'Round ' + n;
const shared =
    '[Event "London"]\n[Round "1"]\n[Site "London ENG"]\n[Date "1872.??.??"]\n[Result "1-0"]';

it('uses the first differing header to distinguish games with the same event and round', () => {
    const a = item('a', shared + '\n[ECO "A81"]');
    const b = item('b', shared + '\n[ECO "C52"]');
    expect(chapterDetail(a, round, [a, b], 'Chapter 6')).toBe('London · Round 1 · A81');
    expect(chapterDetail(b, round, [a, b], 'Chapter 7')).toBe('London · Round 1 · C52');
});

it('falls back to the chapter number without revealing the result or puzzle moves', () => {
    const a = item('a', shared, 'solve'),
        b = item('b', shared, 'solve');
    expect(chapterDetail(b, round, [a, b], 'Chapter 7')).toBe('London · Round 1 · Chapter 7');
    expect(chapterDetail(item('c', '[Event "?"]\n[Round "-"]'), round)).toBeUndefined();
});

it('shows only exceptions to the stored or automatic course mode', () => {
    expect(modeException(item('a', ''), 'read')).toBeUndefined();
    expect(modeException(item('b', '', 'lesson'), 'read')).toBe('lesson');
    expect(modeException(item('c', '[SetUp "1"]', 'solve'), undefined)).toBeUndefined();
    expect(modeException(item('d', '', 'solve'), undefined)).toBe('solve');
});

it('labels Book chapters with or without moves when they differ from the course default', () => {
    const book = item('book', '[Event "Game"] [StudyMode "book"]', 'book');
    expect(modeException(book)).toBe('book');
    expect(modeException(book, 'book')).toBeUndefined();
    const textPage = { ...book, pgn: '[StudyMode "book"]\n\n{Intro} *' };
    expect(modeException(textPage, 'lesson')).toBe('book');
    expect(modeException(textPage)).toBe('book');
    expect(modeException(textPage, 'book')).toBeUndefined();
});
