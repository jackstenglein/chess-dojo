import { CourseType } from '@/database/course';
import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StudyBook, StudyItem } from './book';
import { ItemId, SectionId } from './courseEditor';
import { polgarTask } from './overviewFixtures';
import { StudyCatalog } from './StudyCatalog';

const item = (key: string, name: string): StudyItem => ({
    kind: 'canonical',
    key,
    id: key as ItemId,
    name,
    pgn: '',
    plan: { mode: 'read', side: 'white' },
    allowExport: false,
});
const a1 = item('a1', 'Problem 1');
const a2 = item('a2', 'Problem 2');
const b1 = item('b1', 'Problem 51');
const b2 = item('b2', 'Problem 52');
const book: StudyBook = {
    title: 'Polgar',
    chapters: [
        { name: 'Problems 1-50', items: [a1, a2] },
        { name: 'Problems 51-100', items: [b1, b2] },
    ],
    skipped: 0,
};

function renderCatalog(current: StudyItem, bookValue = book) {
    const props = {
        book: bookValue,
        current,
        done: new Set<string>(),
        workedOn: new Set<string>(),
        historyStatus: 'complete' as const,
        onSelect: vi.fn(),
    };
    const view = renderWithIntl(<StudyCatalog {...props} />);
    return {
        rerender: (next: StudyItem) => view.rerender(<StudyCatalog {...props} current={next} />),
    };
}

const chapter = (name: string) => screen.getByRole('button', { name: new RegExp(name) });

describe('StudyCatalog chapters', () => {
    afterEach(cleanup);

    it('opens only the current chapter', () => {
        renderCatalog(a1);
        expect(chapter('Problems 1-50')).toHaveAttribute('aria-expanded', 'true');
        expect(chapter('Problems 51-100')).toHaveAttribute('aria-expanded', 'false');
    });

    it('lets the member open another chapter and close the current one', () => {
        renderCatalog(a1);
        fireEvent.click(chapter('Problems 51-100'));
        expect(chapter('Problems 51-100')).toHaveAttribute('aria-expanded', 'true');
        fireEvent.click(chapter('Problems 1-50'));
        expect(chapter('Problems 1-50')).toHaveAttribute('aria-expanded', 'false');
    });

    it('opens the chapter the member moves into and closes the one they left', () => {
        const { rerender } = renderCatalog(a1);
        rerender(b1);
        expect(chapter('Problems 51-100')).toHaveAttribute('aria-expanded', 'true');
        expect(chapter('Problems 1-50')).toHaveAttribute('aria-expanded', 'false');
        rerender(b2);
        expect(chapter('Problems 51-100')).toHaveAttribute('aria-expanded', 'true');
    });

    it('reopens a manually closed chapter when the member returns to it', () => {
        const { rerender } = renderCatalog(a1);
        fireEvent.click(chapter('Problems 1-50'));
        expect(chapter('Problems 1-50')).toHaveAttribute('aria-expanded', 'false');
        rerender(b1);
        rerender(a2);
        expect(chapter('Problems 1-50')).toHaveAttribute('aria-expanded', 'true');
    });

    it('keeps each progress count on one line beside a title that can wrap', () => {
        renderCatalog(a1);
        const counts = screen.getAllByText('0 / 2');
        expect(counts).toHaveLength(2);
        for (const count of counts) {
            expect(count).toHaveStyle({ whiteSpace: 'nowrap', flexShrink: '0' });
            expect(count.previousElementSibling).not.toHaveStyle({ whiteSpace: 'nowrap' });
        }
    });

    it('tells apart two chapters with the same name', () => {
        const c1 = item('c1', 'Problem 101');
        const c2 = item('c2', 'Problem 102');
        const repeated: StudyBook = {
            title: 'Silman',
            chapters: [
                { name: 'Section 20', items: [a1, a2] },
                { name: 'Section 13', items: [b1, b2] },
                { name: 'Section 20', items: [c1, c2] },
            ],
            skipped: 0,
        };
        renderCatalog(c1, repeated);
        const [first, last] = screen.getAllByRole('button', { name: /Section 20/ });
        expect(first).toHaveAttribute('aria-expanded', 'false');
        expect(last).toHaveAttribute('aria-expanded', 'true');
        fireEvent.click(last);
        expect(first).toHaveAttribute('aria-expanded', 'false');
        expect(last).toHaveAttribute('aria-expanded', 'false');
    });
});

describe('StudyCatalog chapter settings', () => {
    afterEach(cleanup);

    const course = { type: CourseType.Study, id: 'mine', owner: '' };
    const sectionId = 'shared' as SectionId;
    const joined: StudyBook = {
        ...book,
        chapters: [
            { ...book.chapters[0], course, section: { id: sectionId, description: 'Start here.' } },
            // A copy of a course can share its section IDs.
            {
                ...book.chapters[1],
                course: { ...course, type: CourseType.Member },
                section: { id: sectionId, description: 'Closed chapter.' },
            },
        ],
    };
    const props = {
        book: joined,
        current: a1,
        done: new Set<string>(),
        workedOn: new Set<string>(),
        historyStatus: 'complete' as const,
        onSelect: vi.fn(),
    };

    it('shows readers the description of an open chapter and no settings button', () => {
        renderWithIntl(<StudyCatalog {...props} />);
        expect(screen.getByText('Start here.')).toBeVisible();
        expect(screen.queryByTestId('study-section-settings')).toBeNull();
    });

    it('offers settings beside the chapters of the open course only', () => {
        const onOpen = vi.fn();
        renderWithIntl(<StudyCatalog {...props} sectionSettings={{ course, onOpen }} />);
        const [gear, ...others] = screen.getAllByTestId('study-section-settings');
        expect(others).toEqual([]);
        expect(gear).toHaveAccessibleName('Chapter settings for Problems 1-50');
        expect(gear).toHaveAttribute('aria-pressed', 'false');
        expect(gear.parentElement?.closest('button, [role="button"]')).toBeNull();

        const summary = screen.getByRole('button', { name: /^Problems 1-50/ });
        fireEvent.click(gear);
        expect(onOpen).toHaveBeenCalledExactlyOnceWith(joined.chapters[0]);
        expect(summary).toHaveAttribute('aria-expanded', 'true');
        fireEvent.click(summary);
        expect(summary).toHaveAttribute('aria-expanded', 'false');
        expect(onOpen).toHaveBeenCalledOnce();
    });

    it('offers settings beside the rows of a book of single games', () => {
        const single = { ...joined.chapters[0], items: [a1] };
        const onOpen = vi.fn();
        renderWithIntl(
            <StudyCatalog
                {...props}
                book={{ ...joined, chapters: [single] }}
                sectionSettings={{ course, open: sectionId, onOpen }}
            />,
        );
        const gear = screen.getByTestId('study-section-settings');
        expect(gear).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByTestId('study-item')).not.toContainElement(gear);
        fireEvent.click(gear);
        expect(onOpen).toHaveBeenCalledWith(single);
        expect(props.onSelect).not.toHaveBeenCalled();
    });
});

describe('StudyCatalog one-item chapters', () => {
    afterEach(cleanup);

    const c1 = item('c1', 'Dummy 017');
    const mixed: StudyBook = {
        title: 'Logical Chess',
        chapters: [
            { name: 'Section 4', items: [a1, a2] },
            { name: 'Section 5', items: [c1] },
            { name: 'Section 6', items: [b1, b2] },
        ],
        skipped: 0,
    };

    it('allows one-game chapters to collapse in books that also have longer chapters', () => {
        const { rerender } = renderCatalog(a1, mixed);
        expect(chapter('Section 4')).toHaveAttribute('aria-expanded', 'true');
        expect(chapter('Section 5')).toHaveAttribute('aria-expanded', 'false');
        expect(chapter('Section 6')).toHaveAttribute('aria-expanded', 'false');
        rerender(c1);
        expect(chapter('Section 5')).toHaveAttribute('aria-expanded', 'true');
        expect(chapter('Section 4')).toHaveAttribute('aria-expanded', 'false');
    });

    it('lists a book of single games without chapter headers', () => {
        const games: StudyBook = {
            title: 'Master Games',
            chapters: [
                { name: 'Spassky-Tal 1956', items: [item('g1', 'Spassky-Tal 1956')] },
                { name: 'Geller-Spassky 1955', items: [item('g2', 'Geller-Spassky 1955')] },
            ],
            skipped: 0,
        };
        renderCatalog(games.chapters[0].items[0], games);
        expect(screen.getAllByTestId('study-item').map((row) => row.textContent)).toEqual([
            '1Spassky-Tal 1956',
            '2Geller-Spassky 1955',
        ]);
        expect(document.querySelectorAll('[aria-expanded]')).toHaveLength(0);
    });
});

describe('course milestones in the catalog', () => {
    afterEach(cleanup);
    const enabled: StudyBook = {
        ...book,
        chapters: book.chapters.map((section, index) => ({
            ...section,
            milestones: {
                mode: 'section',
                id: String(index),
                text: {
                    description: 'Practice the finish',
                    tasks: 'Find a forcing move\nTry again',
                },
            },
        })),
    };
    const props = {
        book: enabled,
        current: b2,
        done: new Set([a1.key, a2.key, b2.key]),
        workedOn: new Set<string>(),
        historyStatus: 'complete' as const,
        onSelect: vi.fn(),
    };

    it('opens the current milestone, offers its first unmarked chapter and keeps Chapters available', () => {
        renderWithIntl(<StudyCatalog {...props} />);
        expect(screen.getByRole('tab', { name: 'Milestones', selected: true })).toBeVisible();
        expect(screen.getByText('1 of 2 milestones')).toBeVisible();
        expect(screen.getByText('1 of 2 chapters studied')).toBeVisible();
        expect(screen.getByText('Practice the finish')).toBeVisible();
        expect(screen.getByText(/Find a forcing move/)).toBeVisible();
        expect(screen.queryByRole('checkbox')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
        expect(props.onSelect).toHaveBeenLastCalledWith(b1);
        fireEvent.click(screen.getByRole('tab', { name: 'Chapters' }));
        expect(screen.getByText('Problem 52')).toBeVisible();
    });

    it('keeps the catalog in Chapters when part of the visible book has no milestones', () => {
        renderWithIntl(
            <StudyCatalog
                {...props}
                book={{ ...book, chapters: [enabled.chapters[0], book.chapters[1]] }}
            />,
        );
        expect(screen.queryByRole('tablist')).toBeNull();
        expect(screen.getByText('Problem 52')).toBeVisible();
    });

    it('shows the authored path without states before the full task history is available', () => {
        renderWithIntl(<StudyCatalog {...props} historyStatus='loading' />);
        expect(screen.getByText('2 milestones')).toBeVisible();
        expect(
            screen.queryByText(/chapters studied|Current milestone|Complete|Upcoming/),
        ).toBeNull();
    });

    it('keeps an explicitly finished section and leaves other milestones untracked for logged pages', () => {
        const taskProgress = {
            task: { ...polgarTask, progressBarSuffix: 'Pages', startCount: 0 },
            currentCount: 30,
            mapping: { mapped: false, startCount: 0, unit: 'pages' },
        };
        const view = renderWithIntl(<StudyCatalog {...props} taskProgress={taskProgress} />);
        expect(screen.getByText('Complete')).toBeVisible();
        expect(screen.getByTestId('study-catalog-progress')).toHaveTextContent('4 games');
        expect(screen.getByText('2 milestones')).toBeVisible();
        expect(screen.queryByText(/chapters studied|Current milestone|Upcoming/)).toBeNull();
        view.rerender(
            <StudyCatalog
                {...props}
                taskProgress={taskProgress}
                done={new Set([a1.key, a2.key, b1.key, b2.key])}
            />,
        );
        expect(screen.getByText('2 of 2 milestones')).toBeVisible();
    });

    it('shows an unmarked path on a direct course visit, and hides both tabs when disabled', () => {
        const view = renderWithIntl(<StudyCatalog {...props} browsing />);
        expect(screen.getByText('2 milestones')).toBeVisible();
        expect(
            screen.queryByText(/chapters studied|Current milestone|Complete|Upcoming/),
        ).toBeNull();
        expect(screen.getByRole('button', { name: 'Open chapter' })).toBeVisible();
        view.rerender(<StudyCatalog {...props} book={book} />);
        expect(screen.queryByRole('tablist')).toBeNull();
        expect(screen.getByText('Problem 52')).toBeVisible();
    });
});
