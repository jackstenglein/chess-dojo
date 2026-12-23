import type { Chapter } from '@/database/course';
import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { courseBook, itemsOf, type CanonicalItem } from './book';
import type { ContentsStudy } from './courseContents';
import { CourseContentsPage } from './CourseContentsPage';
import { cohortBook, cohortCourse, polgarTask } from './overviewFixtures';

vi.mock('@/board/Board', () => ({ default: () => null }));
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/components/navigation/Link', async () => ({
    Link: (await import('react')).forwardRef<HTMLAnchorElement, React.ComponentProps<'a'>>(
        (props, ref) => <a {...props} ref={ref} />,
    ),
}));
afterEach(cleanup);

const chapterItems = itemsOf(cohortBook);
const readerHref = (key: string) => '/study/task?item=' + encodeURIComponent(key);
const freshSession = {
    task: polgarTask,
    cohort: '1000-1100',
    mapping: { startCount: 306, mapped: true, unit: 'exercises' },
    currentCount: 306,
    totalCount: 310,
    minutesSpent: 0,
    historyStatus: 'complete',
    done: new Set<string>(),
} satisfies NonNullable<ContentsStudy['session']>;

function showContents(options: Partial<ContentsStudy> = {}) {
    const book = options.book ?? cohortBook;
    const study = {
        courses: [cohortCourse],
        workedOn: new Set<string>(),
        current: itemsOf(book)[0],
        session: freshSession,
        ...options,
        book,
    };
    return renderWithIntl(
        <CourseContentsPage
            study={study}
            source={{ kind: 'task', taskId: 'task' }}
            readerHref={readerHref}
        />,
    );
}

describe('Contents', () => {
    it('uses the edited title, introduction and source on a linked course without repeating the training task', () => {
        showContents({
            courses: [
                {
                    ...cohortCourse,
                    name: 'Winning attacks',
                    about: [
                        {
                            key: 'introduction',
                            text: 'Choose a move.',
                            author: 'A. Player',
                            sourceLabel: 'Workbook',
                            sourceUrl: 'https://example.org/new',
                        },
                    ],
                },
                { ...cohortCourse, id: 'later', name: 'Simulator, Part II' },
            ],
            taskDescription:
                'Study [Study Simulator | Strategy by Original](https://example.org/old).',
        });
        const header = within(screen.getByRole('banner'));
        expect(header.getByRole('heading', { name: 'Winning attacks' })).toBeVisible();
        expect(header.getByText('Choose a move.')).toBeVisible();
        expect(header.getByRole('link', { name: 'Workbook by A. Player' })).toHaveAttribute(
            'href',
            'https://example.org/new',
        );
        expect(header.queryByText(/Original/)).toBeNull();
    });
    it('shows a linked course once, keeping the source link and meaningful section names', () => {
        const courses = [
            { ...cohortCourse, name: 'Simulator, Part I' },
            { ...cohortCourse, id: 'later', name: 'Simulator, Part II' },
        ];
        const book = {
            ...cohortBook,
            title: 'Study Simulator | Strategy',
            chapters: [
                { name: 'Chapter I: Opening', items: chapterItems.slice(0, 2) },
                { name: 'Part II: Attack', items: chapterItems.slice(2, 4) },
                { name: 'Chapter II: Attack', items: chapterItems.slice(4) },
            ],
        };
        showContents({
            courses,
            book,
            taskDescription:
                'Study [Study Simulator | Strategy by A. Player](https://example.org/study).',
        });
        expect(screen.getByRole('heading', { level: 1, name: 'Simulator' })).toBeVisible();
        expect(screen.getByRole('link', { name: 'Strategy by A. Player' })).toHaveAttribute(
            'href',
            'https://example.org/study',
        );
        expect(screen.getByRole('button', { name: 'Opening' })).toHaveAttribute(
            'aria-current',
            'step',
        );
        expect(screen.getByRole('button', { name: 'Part II: Attack' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'Chapter II: Attack' })).toBeVisible();
    });

    it('does not present incomplete history as zero completed chapters', () => {
        showContents({ session: { ...freshSession, historyStatus: 'failed' } });
        expect(screen.queryByRole('progressbar')).toBeNull();
        expect(within(screen.getByRole('banner')).getByText('6 chapters')).toBeVisible();
    });

    it('identifies the course by its kind, cohort, cover and title', () => {
        showContents({
            courses: [
                { ...cohortCourse, name: 'Rook endings', kind: 'endgame', coverUrl: '/rook.png' },
            ],
        });
        const head = within(screen.getByRole('banner'));
        expect(head.getByText('Endgame · Cohort 1000-1100')).toBeVisible();
        expect(head.getByRole('heading', { level: 1, name: 'Rook endings' })).toBeVisible();
        expect(head.getByRole('presentation')).toHaveAttribute('src', '/rook.png');
    });

    it('uses the Reader overview default cover when a course has no kind or cover', () => {
        showContents({ courses: [{ ...cohortCourse, kind: undefined, coverUrl: undefined }] });
        const head = within(screen.getByRole('banner'));
        expect(head.getByRole('presentation')).toHaveAttribute(
            'src',
            '/static/course-covers/course.svg',
        );
    });

    it.each([
        { intro: 'From About', description: 'From the course', expected: 'From About' },
        { intro: ' ', description: 'From the course', expected: 'From the course' },
        { intro: '', description: ' ', expected: 'From the task' },
    ])('uses the first available description: $expected', ({ intro, description, expected }) => {
        showContents({
            courses: [
                { ...cohortCourse, about: [{ key: 'introduction', text: intro }], description },
            ],
            taskDescription: 'From the task',
        });
        expect(screen.getAllByText(expected)).toHaveLength(1);
        for (const other of ['From About', 'From the course', 'From the task'].filter(
            (value) => value !== expected,
        )) {
            expect(screen.queryByText(other)).toBeNull();
        }
    });

    it('offers Read more only beyond 260 characters and toggles the description it controls', () => {
        const short = 'a'.repeat(260);
        const first = showContents({ courses: [{ ...cohortCourse, description: short }] });
        expect(screen.getByText(short)).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Read more' })).toBeNull();
        first.unmount();
        showContents({ courses: [{ ...cohortCourse, description: short + 'b' }] });
        const more = screen.getByRole('button', { name: 'Read more' });
        const controlled = document.getElementById(more.getAttribute('aria-controls') ?? '');
        if (!controlled) throw new Error('Expected the description controlled by Read more');
        expect(getComputedStyle(controlled).getPropertyValue('-webkit-line-clamp')).toBe('3');
        expect(controlled).toContainElement(screen.getByText(short + 'b'));
        expect(more).toHaveAttribute('aria-expanded', 'false');
        fireEvent.click(more);
        const less = screen.getByRole('button', { name: 'Show less' });
        expect(less).toHaveAttribute('aria-expanded', 'true');
        expect(getComputedStyle(controlled).getPropertyValue('-webkit-line-clamp')).toBe('');

        fireEvent.click(less);
        expect(screen.getByRole('button', { name: 'Read more' })).toHaveAttribute(
            'aria-expanded',
            'false',
        );
    });

    it('keeps authored Markdown headings below the course title and preserves description links', () => {
        showContents({
            courses: [
                { ...cohortCourse, description: 'First part only' },
                { ...cohortCourse, id: 'later', description: 'Second part only' },
            ],
            taskDescription: '# Technique\n\n## Opposition\n\n[Workbook](https://example.org/book)',
        });
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(screen.getByText('0 of 6 chapters complete')).toBeVisible();
        expect(screen.queryByText(/2 parts/)).toBeNull();
        expect(screen.queryByText(/part only/)).toBeNull();
        expect(screen.getByRole('heading', { level: 2, name: 'Technique' })).toBeVisible();
        expect(screen.getByRole('heading', { level: 3, name: 'Opposition' })).toBeVisible();
        expect(screen.getByRole('link', { name: 'Workbook' })).toHaveAttribute(
            'href',
            'https://example.org/book',
        );
    });

    it('starts the selected chapter with zero progress and no study history', () => {
        showContents();
        const head = within(screen.getByRole('banner'));
        expect(head.getByRole('link', { name: 'Start · ' + chapterItems[0].name })).toHaveAttribute(
            'href',
            readerHref(chapterItems[0].key),
        );
        expect(head.getByRole('progressbar', { name: 'Chapter progress' })).toHaveAttribute(
            'aria-valuetext',
            '0 of 6 chapters complete',
        );
        expect(head.getByText('0 of 6 chapters complete')).toBeVisible();
        expect(head.queryByText(/\b0m\b|last studied/i)).toBeNull();
    });

    it('counts only completed visible chapters, independently of the training plan target', () => {
        const current = chapterItems[1];
        showContents({
            current,
            session: {
                ...freshSession,
                currentCount: 307,
                done: new Set([
                    chapterItems[0].key,
                    chapterItems[2].key,
                    chapterItems[3].key,
                    'outside',
                ]),
                minutesSpent: 42,
                lastStudy: {
                    at: new Date(2026, 10, 28, 12).toISOString(),
                    itemKey: chapterItems[0].key,
                },
            },
        });
        const head = within(screen.getByRole('banner'));
        expect(head.getByRole('link', { name: 'Continue · ' + current.name })).toHaveAttribute(
            'href',
            readerHref(current.key),
        );
        expect(head.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
        expect(head.getByText('3 of 6 chapters complete')).toBeVisible();
        expect(head.getByText('42m · Last studied Nov 28, 2026')).toBeVisible();
    });

    it('continues after time alone without inventing a last study date', () => {
        showContents({ session: { ...freshSession, minutesSpent: 18 } });
        const head = within(screen.getByRole('banner'));
        expect(
            head.getByRole('link', { name: 'Continue · ' + chapterItems[0].name }),
        ).toHaveAttribute('href', readerHref(chapterItems[0].key));
        expect(head.getByText('0 of 6 chapters complete')).toBeVisible();
        expect(head.getByText('18m')).toBeVisible();
        expect(head.queryByText(/last studied/i)).toBeNull();
    });

    it('opens with the visible, answered About notes under their authored titles in order', () => {
        showContents({
            courses: [
                {
                    ...cohortCourse,
                    about: [
                        { key: 'introduction', text: 'Study four miniatures.' },
                        {
                            key: 'whenToCheck',
                            title: 'Pause here',
                            text: 'Check after three minutes.',
                        },
                        { key: 'outcomes', hidden: true, outcomes: ['Explain the winning move.'] },
                        { key: 'steps', title: 'Unused title', steps: [] },
                        {
                            key: 'references',
                            references: [{ label: 'Collection', url: 'https://example.org/book' }],
                        },
                    ],
                },
            ],
        });
        const notes = within(screen.getByRole('region', { name: 'About this course' }));
        expect(notes.getAllByRole('heading').map((h) => h.textContent)).toEqual([
            'Pause here',
            'Sources and further study',
        ]);
        expect(notes.getByText('Check after three minutes.')).toBeVisible();
        expect(notes.getByRole('link', { name: 'Collection' })).toHaveAttribute(
            'href',
            'https://example.org/book',
        );
        expect(notes.queryByText('Explain the winning move.')).toBeNull();
        expect(notes.queryByText('Unused title')).toBeNull();
        expect(screen.getAllByText('Study four miniatures.')).toHaveLength(1);
    });

    it('marks completed, next and saved chapters and links each card to its own reader chapter', () => {
        const [done, next, saved, untouched] = chapterItems;
        showContents({
            current: next,
            workedOn: new Set([done.key, next.key, saved.key]),
            session: { ...freshSession, currentCount: 307, done: new Set([done.key]) },
        });
        const expected = [
            [done, 'Done'],
            [next, 'Up next'],
            [saved, 'Saved copy'],
            [untouched, ''],
        ] as const;
        expected.forEach(([chapter, status], i) => {
            const name = [`Chapter ${i + 1}`, chapter.name, status].filter(Boolean).join(', ');
            expect(screen.getByRole('link', { name })).toHaveAttribute(
                'href',
                readerHref(chapter.key),
            );
        });
        expect(screen.getByText('2 · Up next')).toBeVisible();
    });

    it('previews a practice chapter from its starting FEN and a read chapter after its moves', () => {
        const first = chapterItems[0];
        if (first.kind !== 'canonical') throw new Error('Expected a course game');
        const fen = '8/6k1/8/8/8/8/4K3/8 w - - 0 1';
        const pgn = '[SetUp "1"]\n[FEN "' + fen + '"]\n\n1. Kd3 Kg6 *';
        const makeItem = (key: string, mode: 'solve' | 'read'): CanonicalItem => ({
            ...first,
            key,
            name: key,
            pgn,
            plan: { mode, side: 'white' },
        });
        const items = [makeItem('Practice', 'solve'), makeItem('Annotated game', 'read')];
        showContents({ book: { title: 'Endings', skipped: 0, chapters: [{ name: '', items }] } });
        const practice = within(screen.getByRole('link', { name: /Chapter 1, Practice/ }));
        expect(practice.getByRole('img', { hidden: true })).toHaveAttribute('data-fen', fen);
        const read = within(screen.getByRole('link', { name: /Chapter 2, Annotated game/ }));
        expect(read.getByRole('img', { hidden: true })).toHaveAttribute(
            'data-fen',
            '8/8/6k1/8/8/3K4/8/8 w - - 2 2',
        );
    });
});

function section(name: string, first: number, count = 1): Chapter {
    const example = cohortCourse.chapters?.[0].modules[0];
    if (!example) throw new Error('Expected the Master Games PGN module');
    return {
        name,
        milestoneDescription: `Study ${name}.`,
        milestoneTasks: `Practice ${name}.`,
        modules: Array.from({ length: count }, (_, i) => ({
            ...example,
            id: `g${first + i}`,
            name: `Game ${first + i}`,
        })),
    };
}

function showSections(
    chapters: Chapter[],
    current = 0,
    milestoneMode?: 'off' | 'section' | 'chapter',
) {
    const course = { ...cohortCourse, chapters, milestoneMode, defaultMode: 'read' };
    const book = courseBook(course);
    const items = itemsOf(book);
    const view = showContents({ book, courses: [course], current: items[current] });
    return { items, view };
}

function chapterLinks() {
    return screen.getAllByRole('link', { name: /^Chapter \d+, Game / });
}

describe('Contents stages and chapter browsing', () => {
    function singleChapter(name: string, number: number): Chapter {
        const chapter = section(name, number);
        return { ...chapter, modules: chapter.modules.map((module) => ({ ...module, name })) };
    }

    it('lists single and multi-chapter sections and marks the section containing the current chapter', () => {
        const { items } = showSections(
            [
                singleChapter('Introduction', 1),
                section('Openings', 2, 8),
                singleChapter('Endgame', 10),
            ],
            0,
            'off',
        );
        const headings = screen.getAllByRole('heading', { level: 3 });
        expect(headings).toHaveLength(3);
        ['Introduction', 'Openings', 'Endgame'].forEach((name, i) => {
            expect(headings[i]).toHaveAccessibleName(name);
        });
        expect(screen.getByRole('heading', { name: '3 sections' })).toBeVisible();
        expect(screen.getByRole('button', { current: 'step' })).toHaveTextContent('Introduction');
        expect(screen.getByRole('link', { name: /Chapter 1, Introduction/ })).toHaveAttribute(
            'href',
            readerHref(items[0].key),
        );
        fireEvent.click(screen.getByRole('button', { name: /Endgame/ }));
        expect(screen.getByRole('link', { name: /Chapter 10, Endgame/ })).toHaveAttribute(
            'href',
            readerHref(items[9].key),
        );
    });

    it('leaves every stage unmarked when the current chapter is outside the visible book', () => {
        const course = {
            ...cohortCourse,
            chapters: Array.from({ length: 7 }, (_, i) => section(`Set ${i + 1}`, i + 1)),
        };
        showContents({ book: courseBook(course), current: chapterItems[0] });
        expect(screen.queryByRole('button', { current: 'step' })).toBeNull();
        expect(screen.getAllByRole('button', { name: /Set \d/ })).toHaveLength(7);
    });

    it.each(['chapter', 'section'] as const)(
        'names the Master Games stages after their games with %s milestones',
        (mode) => {
            const names = ['Carlsen - Caruana', 'Kasparov - Karpov', 'Tal - Botvinnik'];
            showSections(
                names.map((name, i) => singleChapter(name, i + 1)),
                1,
                mode,
            );
            const headings = screen.getAllByRole('heading', { level: 3 });
            expect(headings).toHaveLength(names.length);
            names.forEach((name, i) => {
                expect(headings[i]).toHaveAccessibleName(name);
            });
            expect(screen.getByRole('heading', { name: '3 milestones' })).toBeVisible();
            expect(screen.getByRole('button', { name: /Carlsen - Caruana/ })).toHaveAttribute(
                'aria-expanded',
                'false',
            );
            expect(screen.getByRole('button', { name: /Kasparov - Karpov/ })).toHaveAttribute(
                'aria-current',
                'step',
            );
            expect(
                screen.getByRole('link', { name: 'Chapter 2, Kasparov - Karpov, Up next' }),
            ).toBeVisible();
            expect(screen.queryByRole('link', { name: /^Chapter 1,/ })).toBeNull();
        },
    );

    it('opens the current milestone with its instructions and chapters and folds the others', () => {
        const { items } = showSections(
            [section('First plans', 1, 2), section('King hunt', 3, 2)],
            3,
            'section',
        );
        const first = screen.getByRole('button', { name: /First plans/ });
        const current = screen.getByRole('button', { name: /King hunt/ });
        expect(screen.getByRole('heading', { name: '2 milestones' })).toBeVisible();
        expect(current).toHaveAttribute('aria-current', 'step');
        expect(current).toHaveAttribute('aria-expanded', 'true');
        expect(first).toHaveAttribute('aria-expanded', 'false');
        expect(screen.getByText('Study King hunt.')).toBeVisible();
        expect(screen.getByText('Practice King hunt.')).toBeVisible();
        expect(screen.queryByText('Study First plans.')).toBeNull();
        expect(chapterLinks().map((a) => a.getAttribute('href'))).toEqual(
            items.slice(2).map((item) => readerHref(item.key)),
        );

        fireEvent.click(first);
        expect(current).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByText('Practice King hunt.')).toBeNull();
        expect(screen.getByText('Study First plans.')).toBeVisible();
        expect(chapterLinks().map((a) => a.getAttribute('href'))).toEqual(
            items.slice(0, 2).map((item) => readerHref(item.key)),
        );
    });

    it('links every chapter of an open section in its original order', () => {
        const { items } = showSections([section('Rook endings', 1, 13)]);
        expect(screen.getByRole('heading', { name: '1 section' })).toBeVisible();
        expect(chapterLinks().map((a) => a.getAttribute('href'))).toEqual(
            items.map((item) => readerHref(item.key)),
        );
        expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
    });

    it('keeps every section in the menu and the learning position while browsing', () => {
        showSections(
            Array.from({ length: 11 }, (_, i) => section('Set ' + String(i + 1), i + 1)),
            6,
        );
        expect(screen.getByRole('heading', { name: '11 sections' })).toBeVisible();
        expect(screen.getAllByRole('button', { name: /^Set \d/ })).toHaveLength(11);
        expect(screen.queryByText(/^(Earlier|Later|Stages )/)).toBeNull();
        const current = screen.getByRole('button', { name: 'Set 7' });
        expect(current).toHaveAttribute('aria-expanded', 'true');
        fireEvent.click(screen.getByRole('button', { name: 'Set 11' }));
        expect(current).toHaveAttribute('aria-current', 'step');
        expect(current).toHaveAttribute('aria-expanded', 'false');
        expect(screen.getByRole('link', { name: /^Chapter 11, Game 11/ })).toBeVisible();
        expect(screen.getByRole('link', { name: 'Start · Game 7' })).toBeVisible();
    });

    it('shows a standalone book page directly and a section introduction above the lessons', () => {
        const first = chapterItems[0];
        if (first.kind !== 'canonical') throw new Error('Expected a course game');
        const page: CanonicalItem = {
            ...first,
            name: 'Introduction',
            pgn: '{Welcome to this course.} *',
            plan: { mode: 'book', side: 'white' },
        };
        const intro = {
            ...page,
            key: 'intro',
            name: 'Opening principles',
            pgn: '{Bring [your pieces](https://example.org/study) out early.} *',
        };
        const lesson: CanonicalItem = {
            ...first,
            key: 'next',
            name: 'The Opera Game',
            plan: { mode: 'lesson', side: 'white' },
        };
        const book = {
            title: 'Practice',
            skipped: 0,
            chapters: [
                { name: page.name, items: [page] },
                { name: intro.name, items: [intro, lesson] },
            ],
        };
        showContents({
            book,
            current: lesson,
            session: { ...freshSession, done: new Set([page.key, intro.key]) },
        });
        expect(screen.getByText('2 of 3 chapters complete')).toBeVisible();
        expect(screen.getByText('1 lesson')).toBeVisible();
        expect(
            screen.getByRole('link', { name: 'Chapter 3, The Opera Game, Up next' }),
        ).toHaveAttribute('href', readerHref(lesson.key));
        const read = screen.getByRole('button', { name: /Read introduction/ });
        expect(read).toHaveTextContent('Done');
        expect(read).toHaveAttribute('aria-expanded', 'false');
        fireEvent.click(read);
        expect(screen.getByRole('link', { name: 'your pieces' })).toHaveAttribute(
            'href',
            'https://example.org/study',
        );
        expect(screen.getByRole('link', { name: /Chapter 2, Opening principles/ })).toHaveAttribute(
            'href',
            readerHref(intro.key),
        );
        fireEvent.click(screen.getByRole('button', { name: 'Introduction' }));
        expect(screen.getByText('Welcome to this course.')).toBeVisible();
        expect(screen.getByRole('link', { name: /Chapter 1, Introduction/ })).toHaveAttribute(
            'href',
            readerHref(page.key),
        );
        fireEvent.click(screen.getByRole('button', { name: 'Opening principles' }));
        expect(screen.getByRole('button', { name: /Read introduction/ })).toHaveAttribute(
            'aria-expanded',
            'false',
        );
    });

    it.each([
        '{Opening} 1. e4 e5 *',
        '[SetUp "1"]\n[FEN "8/6k1/8/8/8/8/4K3/8 w - - 0 1"]\n\n{Diagram} *',
        '*',
    ])('keeps book chapters with moves, a position or no text as reader links (%s)', (pgn) => {
        const first = chapterItems[0];
        if (first.kind !== 'canonical') throw new Error('Expected a course game');
        const item: CanonicalItem = { ...first, pgn, plan: { mode: 'book', side: 'white' } };
        const book = {
            ...cohortBook,
            chapters: [
                {
                    name: 'Study games',
                    course: cohortBook.chapters[0].course,
                    items: [item, chapterItems[1]],
                },
            ],
        };
        showContents({ book });
        expect(screen.getByRole('heading', { name: '1 section' })).toBeVisible();
        expect(screen.queryByRole('button', { name: /Read introduction/ })).toBeNull();
        expect(screen.getByRole('link', { name: /Chapter 1,/ })).toHaveAttribute(
            'href',
            readerHref(item.key),
        );
    });

    it.each([
        {
            structure: 'single course-titled section with milestones off',
            chapters: [section(cohortCourse.name, 1, 10)],
            mode: 'off' as const,
        },
        {
            structure: 'flat collection of one-game sections named after their games',
            chapters: Array.from({ length: 10 }, (_, i) => section(`Game ${i + 1}`, i + 1)),
            mode: undefined,
        },
    ])(
        'shows six cards from the next chapter and browses every game in a $structure',
        ({ chapters, mode }) => {
            const { items } = showSections(chapters, 2, mode);
            expect(screen.getByRole('heading', { name: 'Up next' })).toBeVisible();
            expect(screen.queryByText(/^Practice /)).toBeNull();
            const getHrefs = () => chapterLinks().map((a) => a.getAttribute('href'));
            const nextSix = items.slice(2, 8).map((item) => readerHref(item.key));
            expect(getHrefs()).toEqual(nextSix);
            fireEvent.click(screen.getByRole('button', { name: 'Browse all 10 games' }));
            expect(getHrefs()).toEqual(items.map((item) => readerHref(item.key)));
            fireEvent.click(screen.getByRole('button', { name: 'Show less' }));
            expect(getHrefs()).toEqual(nextSix);
        },
    );

    it.each([
        { first: '1. d4 *', label: 'Browse all 7 games', bookIcon: false },
        {
            first: '[StudyMode "book"]\n[Event "Notes"]\n\n[Date "?"]\n\n{note} *',
            label: 'Browse all 7 chapters',
            bookIcon: true,
        },
        { first: '{Introduction} *', label: 'Browse all 7 chapters', bookIcon: true },
        {
            first: '[StudyMode "lesson"]\n\n{Introduction} *',
            label: 'Browse all 7 chapters',
            bookIcon: false,
        },
        {
            first: '[FEN "8/8/8/8/8/3k4/8/3K4 b - - 0 37"]\n\n*',
            label: 'Browse all 7 chapters',
            bookIcon: false,
        },
    ])('gives "$first" the right thumbnail and browse label', ({ first, label, bookIcon }) => {
        const chapter = section(cohortCourse.name, 1);
        const course = {
            ...cohortCourse,
            defaultMode: 'book',
            chapters: [
                {
                    ...chapter,
                    modules: [
                        {
                            ...chapter.modules[0],
                            pgns: [first, ...Array<string>(6).fill('1. e4 *')],
                        },
                    ],
                },
            ],
        };
        showContents({ book: courseBook(course), courses: [course] });
        const firstCard = within(screen.getAllByTestId('contents-chapter')[0]);
        if (bookIcon) expect(firstCard.getByTestId('MenuBookOutlinedIcon')).toBeVisible();
        else expect(firstCard.getByRole('img', { hidden: true })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: label })).toBeVisible();
    });

    it('offers the progress map above eighty chapters and shows its legend while open', () => {
        const { view } = showSections([section('Tactics', 1, 80)]);
        expect(screen.queryByRole('button', { name: /Browse all/ })).toBeNull();
        view.unmount();
        const { items } = showSections([section('Tactics', 1, 81)]);
        const browse = screen.getByRole('button', { name: 'Browse all 81 games' });
        expect(screen.queryByRole('region', { name: 'What is inside' })).toBeNull();
        expect(screen.queryByRole('group', { name: 'Chapter status' })).toBeNull();
        fireEvent.click(browse);
        const legend = within(screen.getByRole('group', { name: 'Chapter status' }));
        for (const status of ['Done', 'Saved copy', 'No mark or copy'])
            expect(legend.getByText(status)).toBeVisible();
        const map = within(screen.getByRole('region', { name: 'What is inside' }));
        expect(map.getAllByRole('link')).toHaveLength(81);
        expect(
            map.getByRole('link', { name: 'Chapter 81: Game 81 · No mark or copy' }),
        ).toHaveAttribute('href', readerHref(items[80].key));
        fireEvent.click(screen.getByRole('button', { name: 'Show less' }));
        expect(screen.queryByRole('group', { name: 'Chapter status' })).toBeNull();
        expect(screen.queryByRole('region', { name: 'What is inside' })).toBeNull();
    });
});
