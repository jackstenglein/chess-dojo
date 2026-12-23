import { renderWithIntl } from '@/i18n/intl.test';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { courseBook } from './book';
import { CourseChapterIndex } from './CourseChapterIndex';
import { polgarPart1, polgarPart2 } from './overviewFixtures';

const push = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/components/navigation/Link', async () => ({
    Link: (await import('react')).forwardRef<HTMLAnchorElement, React.ComponentProps<'a'>>(
        (props, ref) => <a {...props} ref={ref} />,
    ),
}));
const href = (key: string) => '/study/test?item=' + encodeURIComponent(key);

describe('CourseChapterIndex', () => {
    afterEach(cleanup);
    it('groups a large standalone part by its named sections', () => {
        const source = courseBook(polgarPart1);
        const section = source.chapters[0];
        const book = {
            ...source,
            chapters: [
                { ...section, name: 'Early puzzles', items: section.items.slice(0, 50) },
                { ...section, name: 'Later puzzles', items: section.items.slice(50) },
            ],
        };
        renderWithIntl(
            <CourseChapterIndex
                study={{ book, workedOn: new Set(), courses: [] }}
                readerHref={href}
            />,
        );
        const sections = screen.getAllByTestId('course-map-expand');
        expect(sections.map((s) => s.getAttribute('aria-label'))).toEqual([
            'Early puzzles, chapters 1 to 50',
            'Later puzzles, chapters 51 to 124',
        ]);
        expect(screen.getAllByTestId('course-map-cell')).toHaveLength(124);
    });
    it('draws a cell per chapter, keeps one tab stop per part, and lets members open the exact focused chapter', () => {
        const a = courseBook(polgarPart1).chapters,
            b = courseBook(polgarPart2).chapters;
        const items = a.concat(b).flatMap((c) => c.items);
        renderWithIntl(
            <CourseChapterIndex
                study={{
                    book: { title: 'Polgar', chapters: [...a, ...b], skipped: 0 },
                    courses: [],
                    workedOn: new Set([items[0].key, items[1].key]),
                    session: { done: new Set([items[0].key]) },
                }}
                readerHref={href}
            />,
        );
        const parts = screen.getAllByTestId('course-map-part');
        expect(parts).toHaveLength(2);
        expect(screen.queryAllByTestId('course-chapter')).toHaveLength(0);
        expect(screen.getAllByTestId('course-map-cell')).toHaveLength(items.length);
        expect(
            screen.getAllByTestId('course-map-cell').filter((c) => c.tabIndex === 0),
        ).toHaveLength(2);
        const cells = within(parts[0]).getAllByTestId('course-map-cell');
        expect(cells.slice(0, 3).map((c) => c.dataset.status)).toEqual(['done', 'saved', 'unseen']);
        act(() => cells[0].focus());
        fireEvent.pointerOver(cells[0], { pointerType: 'mouse' });
        fireEvent.keyDown(cells[0], { key: 'End' });
        expect(cells.at(-1)).toHaveFocus();
        expect(within(parts[0]).getByTestId('course-map-detail')).toHaveTextContent('Problem 430');
        fireEvent.click(cells[cells.length - 1]);
        expect(push).toHaveBeenCalledWith(href(a[0].items[a[0].items.length - 1].key));
        fireEvent.click(within(parts[0]).getByTestId('course-map-expand'));
        expect(within(parts[0]).getAllByTestId('course-chapter')).toHaveLength(24);
        fireEvent.change(within(parts[0]).getByRole('combobox'), { target: { value: '5' } });
        expect(within(parts[0]).getAllByTestId('course-chapter').at(-1)).toHaveTextContent(
            'Problem 430',
        );
    });
});
