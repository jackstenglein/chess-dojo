import { Clock } from '@/components/timer/clock';
import { Timer, TimerContext } from '@/components/timer/TimerContext';
import { Requirement } from '@/database/requirement';
import { renderWithIntl } from '@/i18n/intl.test';
import { Chess } from '@jackstenglein/chess';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { DetachedWindowAPI } from 'happy-dom';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { CanonicalItem, StudyBook } from './book';
import {
    initialLessonState,
    ItemId,
    ItemPlan,
    Lesson,
    LessonEvent,
    readLesson,
    reduceLesson,
} from './courseEditor';
import { PracticeStatus, StudyPanel, StudyPanelProps } from './StudyPanel';
import { StudySessionState } from './useStudy';

declare const happyDOM: DetachedWindowAPI;

const auth = vi.hoisted(() => ({ user: { username: 'student' } }));

vi.mock('@/auth/Auth', () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock('@/board/pgn/pgnText/PgnText', () => ({
    PgnTextBanners: () => null,
    UnderboardPgnText: ({ textSize }: { textSize?: number }) => (
        <div data-testid='pgn-text' data-text-size={textSize} />
    ),
}));
vi.mock('./StudyBrowseNotice', () => ({ StudyBrowseNotice: () => null }));

const item = (key: string, name: string): CanonicalItem => ({
    kind: 'canonical',
    key,
    id: key as ItemId,
    name,
    pgn: '',
    plan: { mode: 'read', side: 'white' },
    allowExport: false,
});
const first = item('k1', 'Problem 7');
const second = item('k2', 'Problem 8');
const book: StudyBook = {
    title: 'Polgar',
    chapters: [{ name: 'Problems', items: [first, second] }],
    skipped: 0,
};

const timer = {
    isRunning: false,
    isPaused: false,
    clock: { kind: 'idle' },
    timerSeconds: 0,
    onStart: vi.fn(),
    onPause: vi.fn(),
} as unknown as Timer;

const session: StudySessionState = {
    task: { id: 'polgar' } as Requirement,
    cohort: '1500-1600',
    currentCount: 0,
    totalCount: 0,
    minutesSpent: 0,
    mapping: { mapped: false, startCount: 0, unit: '' },
    done: new Set(),
    historyStatus: 'complete',
    canUndo: false,
    markItemDone: vi.fn(),
    undoMark: vi.fn(),
    switchTimer: vi.fn(),
    takeOverTimer: vi.fn(),
    timer: { kind: 'attached', pausedBy: 'nobody' },
    timerNoticeShown: false,
    onTimerNoticeShown: vi.fn(),
};
const elsewhere = (timer: StudySessionState['timer'], timerNoticeShown = false) => ({
    ...session,
    timer,
    timerNoticeShown,
    onTimerNoticeShown: vi.fn(),
    switchTimer: vi.fn().mockResolvedValue(undefined),
    takeOverTimer: vi.fn().mockResolvedValue(undefined),
});

function renderPanel(overrides: Partial<StudyPanelProps> = {}, timerValue = timer) {
    const props: StudyPanelProps = {
        book,
        current: first,
        session,
        hasCopy: false,
        isDone: false,
        status: { kind: 'prompt', toMove: 'white' },
        mark: { canUndo: false, saving: false, onUndo: vi.fn() },
        onMarkDone: vi.fn(),
        onSelect: vi.fn(),
        onSetMode: vi.fn(),
        ...overrides,
    };
    const tree = (p: StudyPanelProps) => (
        <TimerContext.Provider value={timerValue}>
            <StudyPanel {...p} />
        </TimerContext.Provider>
    );
    const view = renderWithIntl(tree(props));
    return {
        props,
        rerender: (more: Partial<StudyPanelProps>) => view.rerender(tree({ ...props, ...more })),
    };
}

afterEach(cleanup);

describe('chapter mode choices', () => {
    const chapter: CanonicalItem = {
        ...first,
        pgn: '[StudyMode "book"]\n\n{Introduction} *',
        plan: { mode: 'book', side: 'white' },
    };

    it.each([
        ['memorize', 'Memorize', 'Read or memorize', 'memorize'],
        ['lesson', 'Lesson', 'Read or play the lesson', 'lesson'],
        ['solve', 'Solve', 'Read or solve', 'solve'],
        ['read', 'Solve', 'Read or solve', 'solve'],
        ['book', 'Solve', 'Read, Solve, or Book', 'solve'],
    ] as const)(
        'names the practice choice for a %s chapter while browsing',
        (mode, label, name, choice) => {
            const { props } = renderPanel({
                current: { ...first, plan: { mode, side: 'white' } },
                status: undefined,
            });
            const group = screen.getByRole('group', { name });
            const button = within(group).getByRole('button', { name: label });
            expect(button).toBeVisible();
            fireEvent.click(button);
            expect(props.onSetMode).toHaveBeenCalledWith(choice);
        },
    );

    it('offers the authored Book alongside the course defaults for a chapter without moves', () => {
        renderPanel({ current: chapter, bookContent: <p>Chapter</p>, status: undefined });
        expect(screen.getByTestId('study-mode-book')).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByTestId('study-mode-read')).toBeVisible();
        expect(screen.getByTestId('study-mode-solve')).toBeVisible();
    });

    it.each([
        { offerBook: false, name: 'Read or memorize', labels: ['Read', 'Memorize'] },
        { offerBook: true, name: 'Read, Memorize, or Book', labels: ['Read', 'Memorize', 'Book'] },
    ])(
        'offers the same $name choices as buttons and in the dropdown',
        ({ offerBook, name, labels }) => {
            const { props } = renderPanel({
                current: {
                    ...first,
                    plan: { mode: 'memorize', side: 'white' },
                    offeredModes: offerBook ? ['read', 'book'] : ['read'],
                },
            });
            const group = screen.getByRole('group', { name });
            const select = screen.getByLabelText(name, { selector: 'select' });
            expect(
                within(group)
                    .getAllByRole('button')
                    .map((button) => button.textContent),
            ).toEqual(labels);
            expect(
                within(select)
                    .getAllByRole('option', { hidden: true })
                    .map((option) => option.textContent),
            ).toEqual(labels);
            expect(select).toHaveValue('memorize');
            fireEvent.change(select, { target: { value: 'read' } });
            expect(props.onSetMode).toHaveBeenLastCalledWith('read');
            fireEvent.change(select, { target: { value: 'memorize' } });
            expect(props.onSetMode).toHaveBeenLastCalledWith('memorize');
        },
    );

    it('offers all five modes separately and marks the one on screen', () => {
        const all = ['read', 'solve', 'memorize', 'lesson', 'book'] as const;
        const current: CanonicalItem = { ...first, offeredModes: [...all] };
        const { props, rerender } = renderPanel({ current, mode: 'memorize' });
        const name = 'Read, Solve, Memorize, Lesson, or Book';
        const group = within(screen.getByRole('group', { name }));
        expect(group.getAllByRole('button').map((button) => button.textContent)).toEqual([
            'Read',
            'Solve',
            'Memorize',
            'Lesson',
            'Book',
        ]);
        const pressed = () =>
            all.filter(
                (mode) =>
                    screen.getByTestId(`study-mode-${mode}`).getAttribute('aria-pressed') ===
                    'true',
            );
        expect(pressed()).toEqual(['memorize']);
        expect(screen.getByText('Play both sides of the game from memory.')).toBeVisible();
        rerender({ mode: 'solve' });
        expect(pressed()).toEqual(['solve']);
        expect(screen.queryByText('Play both sides of the game from memory.')).toBeNull();
        for (const mode of ['read', 'memorize', 'lesson', 'book'] as const) {
            fireEvent.click(screen.getByTestId(`study-mode-${mode}`));
            expect(props.onSetMode).toHaveBeenLastCalledWith(mode);
        }
    });

    it('labels the mode switch "Solve or Lesson" when Read is unavailable', () => {
        renderPanel({
            current: { ...first, plan: { mode: 'lesson', side: 'white' }, offeredModes: ['solve'] },
        });
        expect(screen.getByRole('group', { name: 'Solve or Lesson' })).toBeVisible();
        expect(screen.queryByTestId('study-mode-read')).toBeNull();
    });

    it.each([
        { name: 'Read', bookContent: undefined, content: () => screen.getByTestId('pgn-text') },
        {
            name: 'Book',
            bookContent: <p>Chapter</p>,
            content: () => screen.getByText('Chapter'),
        },
    ])(
        'names the $name region after the item instead of showing the titles',
        ({ bookContent, content }) => {
            const { rerender } = renderPanel({ status: undefined, bookContent });
            const titles = ['Problem 7', 'Problems'];
            for (const title of titles) expect(screen.queryByText(title)).toBeNull();
            const region = screen.getByRole('region', { name: 'Problem 7' });
            expect(region).toContainElement(content());
            // No empty title container is left above the text.
            expect(screen.getByTestId('study-panel').firstElementChild).toBe(region);

            rerender({ current: second });
            expect(screen.getByRole('region', { name: 'Problem 8' })).toBeVisible();
            expect(screen.queryByText('Problem 8')).toBeNull();
        },
    );

    it.each(['solve', 'memorize'] as const)(
        'shows the titles in %s, even when Book content is available',
        (mode) => {
            const { rerender } = renderPanel({
                current: { ...first, plan: { mode, side: 'white' } },
            });
            const expectTitles = () => {
                for (const title of ['Problem 7', 'Problems']) {
                    expect(screen.getByText(title)).toBeVisible();
                }
                expect(screen.queryByRole('region')).toBeNull();
            };
            expectTitles();
            rerender({ bookContent: <p>Chapter</p> });
            expectTitles();
        },
    );

    it.each([
        { name: 'Read', bookContent: undefined },
        { name: 'Book', bookContent: <p>Chapter</p> },
    ])('keeps the copy label and the link to the working copy in $name', ({ bookContent }) => {
        const onOpenCopy = vi.fn();
        const { rerender } = renderPanel({ status: undefined, bookContent, hasCopy: true });
        expect(screen.getByTestId('study-your-copy')).toBeVisible();
        expect(screen.queryByText('Problem 7')).toBeNull();

        rerender({ hasCopy: false, onOpenCopy });
        expect(screen.queryByTestId('study-your-copy')).toBeNull();
        expect(screen.getByText('Saved chapter preview')).toBeVisible();
        fireEvent.click(screen.getByRole('button', { name: 'Open your copy' }));
        expect(onOpenCopy).toHaveBeenCalledOnce();
    });

    it('hides the switch for a Book chapter without moves when the course switch is off', () => {
        renderPanel({
            current: { ...chapter, offeredModes: [] },
            bookContent: <p>Chapter</p>,
            status: undefined,
        });
        expect(screen.queryByTestId('study-mode-switch')).toBeNull();
        expect(screen.queryByRole('combobox', { hidden: true })).toBeNull();
    });
});

describe('the edit button', () => {
    const prompt: PracticeStatus = { kind: 'prompt', toMove: 'white' };
    const lesson: PracticeStatus = {
        kind: 'lesson',
        state: initialLessonState(
            readLesson(new Chess({ pgn: '{Start here.} 1. e4 *' }), {
                mode: 'lesson',
                side: 'white',
            }),
        ),
        send: vi.fn(),
        hasPrevious: false,
        review: vi.fn(),
    };

    it.each<[ItemPlan['mode'], PracticeStatus | undefined, CanonicalItem['offeredModes']]>([
        ['read', undefined, undefined],
        ['solve', prompt, []],
        ['memorize', prompt, ['read', 'solve', 'book']],
        ['lesson', lesson, undefined],
    ])('sits left of the settings in %s for editors only', (mode, status, offeredModes) => {
        const current: CanonicalItem = { ...first, plan: { mode, side: 'white' }, offeredModes };
        const onEditChapter = vi.fn();
        const { rerender } = renderPanel({ current, status, onEditChapter });
        const buttons = within(screen.getByTestId('study-footer')).getAllByRole('button');
        const settings = buttons.indexOf(screen.getByTestId('study-text-settings'));
        expect(buttons[settings - 1]).toHaveAccessibleName('Edit chapter');
        rerender({ session: undefined });
        fireEvent.click(screen.getByRole('button', { name: 'Edit chapter' }));
        expect(onEditChapter).toHaveBeenCalledOnce();

        rerender({ onEditChapter: undefined });
        expect(screen.queryByRole('button', { name: 'Edit chapter' })).toBeNull();
        expect(screen.getByTestId('study-text-settings')).toBeVisible();
    });
});

describe('StudyPanel and the Next arrow', () => {
    const third = item('k3', 'Problem 9');
    const longer: StudyBook = {
        ...book,
        chapters: [{ name: 'Problems', items: [first, second, third] }],
    };

    it('skips completed items on Next and otherwise opens the next item in order', () => {
        const { props } = renderPanel({
            book: longer,
            session: { ...session, done: new Set(['k2']) },
        });
        fireEvent.click(screen.getByTestId('study-next'));
        expect(props.onSelect).toHaveBeenCalledWith(third);

        const plain = renderPanel({ book: longer, session: { ...session, done: new Set() } });
        fireEvent.click(screen.getAllByTestId('study-next')[1]);
        expect(plain.props.onSelect).toHaveBeenCalledWith(second);
    });

    it('skips completed items on Next after marking the current item', () => {
        const { props } = renderPanel({
            book: longer,
            status: undefined,
            isDone: true,
            mark: { canUndo: true, saving: false, onUndo: vi.fn() },
            session: { ...session, done: new Set(['k1', 'k2']) },
        });
        fireEvent.click(screen.getByTestId('study-mark-next'));
        expect(props.onSelect).toHaveBeenCalledWith(third);
    });
});

describe('StudyPanel in solve mode', () => {
    it.each([
        [
            'memorize',
            'Play both sides of the game from memory.',
            'Play the game from memory or give up to see the moves.',
        ],
        [
            'solve',
            'Find the best move. The full line stays hidden until you solve the position.',
            'Solve the position or give up to see the solution.',
        ],
    ] as const)(
        'shows the %s instructions for each way of reviewing the line',
        (mode, prompt, restricted) => {
            const current: CanonicalItem = { ...first, plan: { mode, side: 'white' } };
            const { rerender } = renderPanel({ current });
            const card = within(screen.getByTestId('study-solve-card'));
            expect(card.getByText(prompt)).toBeVisible();
            rerender({
                current: { ...current, offeredModes: [] },
                solveReview: { kind: 'inline', pgn: '1. e4 e5 *', giveUp: vi.fn() },
            });
            expect(card.getByText(restricted)).toBeVisible();
            expect(card.getByRole('button', { name: 'Give up' })).toBeVisible();
        },
    );

    it('shows the side to move and Show solution instead of the move list, with Done off', () => {
        const { props } = renderPanel();
        expect(screen.getByText('White to move')).toBeVisible();
        expect(screen.queryByTestId('pgn-text')).toBeNull();
        expect(screen.getByTestId('study-mark-done')).toBeDisabled();
        expect(screen.getByTestId('study-next')).toBeEnabled();
        fireEvent.click(screen.getByTestId('study-show-solution'));
        expect(props.onSetMode).toHaveBeenCalledWith('read');
    });

    it("shows the author's feedback after a wrong move", () => {
        renderPanel({
            status: { kind: 'wrong', toMove: 'black', feedback: 'The king slips away.' },
        });
        expect(screen.getByText('Black to move')).toBeVisible();
        expect(screen.getByText('The king slips away.')).toBeVisible();
        expect(screen.getByTestId('study-mark-done')).toBeDisabled();
    });

    it('disables Done while saving a solution and enables it if the save fails', () => {
        renderPanel({
            status: { kind: 'complete' },
            mark: { canUndo: false, saving: true, onUndo: vi.fn() },
        });
        expect(screen.getByTestId('study-mark-done')).toBeDisabled();
        cleanup();

        const { props } = renderPanel({ status: { kind: 'complete' } });
        expect(screen.getByTestId('study-solve-card')).toHaveTextContent(/^Solved\.$/);
        expect(screen.getByTestId('study-mark-done')).toBeEnabled();
        expect(screen.queryByTestId('study-mark-next')).toBeNull();
        fireEvent.click(screen.getByTestId('study-mark-done'));
        expect(props.onMarkDone).toHaveBeenCalledTimes(1);
    });

    it('lets students mark a position done when it has no saved solution', () => {
        const { props } = renderPanel({
            status: { kind: 'freePlay', toMove: 'black' },
            solveReview: { kind: 'inline', pgn: '*', giveUp: vi.fn() },
        });
        expect(screen.getByTestId('study-mark-done')).toBeEnabled();
        expect(screen.getByText('Black to move')).toBeVisible();
        expect(screen.getByText(/no saved solution/i)).toBeVisible();
        expect(screen.queryByTestId('study-give-up')).toBeNull();
        expect(screen.queryByTestId('study-show-solution')).toBeNull();
        fireEvent.click(screen.getByTestId('study-mark-done'));
        expect(props.onMarkDone).toHaveBeenCalledOnce();
    });

    it('explains why a position without a student move cannot be solved', () => {
        renderPanel({ status: { kind: 'empty' } });
        expect(screen.getByTestId('study-solve-card')).toHaveTextContent(
            'No moves played from this position.',
        );
        expect(screen.getByTestId('study-mark-done')).toBeDisabled();
    });

    it('swaps Done for Undo once solved and marked, with only the status on the card', () => {
        const onUndo = vi.fn();
        const { props } = renderPanel({
            isDone: true,
            status: { kind: 'complete' },
            mark: { canUndo: true, saving: false, onUndo },
        });
        expect(screen.getByTestId('study-solve-card')).toHaveTextContent(/^Solved\.$/);
        expect(screen.queryByTestId('study-mark-done')).toBeNull();
        const middle = screen.getByRole('button', { name: 'Undo' });
        expect(middle).not.toHaveAttribute('aria-pressed');
        expect(middle).toHaveTextContent(/^$/);
        fireEvent.click(screen.getByTestId('study-undo-mark'));
        expect(onUndo).toHaveBeenCalledTimes(1);
        const next = screen.getByTestId('study-mark-next');
        expect(next).toHaveAccessibleName('Next');
        expect(next).toHaveTextContent(/^$/);
        fireEvent.click(next);
        expect(props.onSelect).toHaveBeenCalledWith(second);
    });

    it('keeps Undo in the footer when the member comes back to an item they solved', () => {
        const onUndo = vi.fn();
        renderPanel({ isDone: true, mark: { canUndo: true, saving: false, onUndo } });
        expect(screen.getByText('White to move')).toBeVisible();
        expect(screen.queryByTestId('study-mark-done')).toBeNull();
        expect(screen.getByTestId('study-mark-next')).toHaveAccessibleName('Next');
        fireEvent.click(screen.getByTestId('study-undo-mark'));
        expect(onUndo).toHaveBeenCalledTimes(1);
    });

    it('switches modes from the footer', () => {
        const { props } = renderPanel();
        fireEvent.click(screen.getByTestId('study-mode-read'));
        expect(props.onSetMode).toHaveBeenCalledWith('read');
    });
});

describe('StudyPanel in lesson mode', () => {
    const plan: ItemPlan = { mode: 'lesson', side: 'white' };
    const current: CanonicalItem = { ...first, plan };
    const lesson = readLesson(
        new Chess({
            pgn: '{Start here.} 1. e4 {[%dojoHint Advance] Central space.} (1. d4 {Try the other pawn.}) e5 2. Nf3 {Well played.} *',
        }),
        plan,
    );
    const start: LessonEvent = { type: 'start' };
    const hint: LessonEvent = { type: 'hint', choice: 'shown' };
    const showMove: LessonEvent = { type: 'showMove' };
    const next: LessonEvent = { type: 'next' };
    const e4: LessonEvent = { type: 'move', move: { from: 'e2', to: 'e4' } };
    const d4: LessonEvent = { type: 'move', move: { from: 'd2', to: 'd4' } };
    const nf3: LessonEvent = { type: 'move', move: { from: 'g1', to: 'f3' } };
    const play = (played: Lesson, ...events: LessonEvent[]): PracticeStatus => ({
        kind: 'lesson',
        state: events.reduce(
            (state, event) => reduceLesson(state, event).state,
            initialLessonState(played),
        ),
        send: vi.fn(),
        hasPrevious: false,
        review: vi.fn(),
    });
    const after = (...events: LessonEvent[]) => play(lesson, ...events);
    const button = (name: string) => screen.getByRole('button', { name });
    const expectOutsideScrollArea = (name: string, content: HTMLElement) => {
        expect(content.parentElement).toHaveStyle('overflow-y: auto');
        expect(content.parentElement).not.toContainElement(button(name));
        expect(screen.getByTestId('study-lesson-actions')).toContainElement(button(name));
    };
    const expectActions = (...names: string[]) => {
        const row = within(screen.getByTestId('study-lesson-actions')).getAllByRole('button');
        expect(row).toHaveLength(names.length);
        names.forEach((name, index) => expect(row[index]).toHaveAccessibleName(name));
    };

    beforeEach(() => localStorage.clear());
    afterEach(() => localStorage.clear());

    it('starts with the text and names its region instead of showing titles or the side to move', () => {
        const status = after(start);
        const { rerender } = renderPanel({ current, status });
        const region = screen.getByRole('region', { name: 'Problem 7' });
        const text = screen.getByText('Start here.');
        expect(region).toContainElement(text);
        expect(screen.getByTestId('study-panel').firstElementChild).toBe(region);
        for (const hidden of [
            'Problem 7',
            'Problems',
            'White to move',
            '1. e4',
            'Central space.',
        ]) {
            expect(screen.queryByText(hidden)).toBeNull();
        }
        expectOutsideScrollArea('Hide hint', text);
        expectOutsideScrollArea('Show the move', text);
        expect(button('Show the move')).toHaveAttribute('aria-expanded', 'false');

        rerender({ status, hasCopy: true });
        expect(screen.getByTestId('study-your-copy')).toBeVisible();
        expect(screen.queryByText('Problem 7')).toBeNull();
    });

    it.each([
        { name: 'an automatic', events: [start] },
        { name: 'a requested', events: [start, hint] },
    ])('shows $name hint in its own callout below the text', ({ events }) => {
        const status = after(...events);
        renderPanel({ current, status });
        const callout = screen.getByTestId('study-lesson-hint');
        expect(callout).toHaveTextContent(/^HintAdvance$/);
        expect(callout).toHaveClass('MuiAlert-outlined');
        expect(callout.querySelector('svg')).not.toBeNull();
        expect(callout.previousElementSibling).toBe(screen.getByText('Start here.'));
        expect(button('Hide hint')).toHaveAttribute('aria-expanded', 'true');
        expectOutsideScrollArea('Hide hint', callout);
        expectOutsideScrollArea('Show the move', callout);
        fireEvent.click(button('Hide hint'));
        expect(status.kind === 'lesson' && status.send).toHaveBeenCalledExactlyOnceWith({
            type: 'hint',
            choice: 'hidden',
        });
    });

    it('waits for the student to ask for the hint when the setting is off', () => {
        localStorage.setItem('study.alwaysShowHints:student', 'false');
        const status = after(start);
        renderPanel({ current, status });
        expect(screen.queryByTestId('study-lesson-hint')).toBeNull();
        expect(button('Hint')).toHaveAttribute('aria-expanded', 'false');
        fireEvent.click(button('Hint'));
        expect(status.kind === 'lesson' && status.send).toHaveBeenCalledExactlyOnceWith(hint);
    });

    it.each(['"no"', 'null', 'not json'])('shows hints for the invalid setting %s', (stored) => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        onTestFinished(() => warn.mockRestore());
        localStorage.setItem('study.alwaysShowHints:student', stored);
        renderPanel({ current, status: after(start) });
        expect(screen.getByTestId('study-lesson-hint')).toBeVisible();
    });

    it('scrolls to a requested hint but keeps the text above an automatic hint in view', () => {
        const offsetTop = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockReturnValue(120);
        onTestFinished(() => offsetTop.mockRestore());
        const { rerender } = renderPanel({ current, status: after(start) });
        const scrollTop = () => screen.getByText('Start here.').parentElement?.scrollTop;
        expect(scrollTop()).toBe(0);
        rerender({ status: after(start, hint) });
        expect(scrollTop()).toBe(120);
        rerender({ status: after(start) });
        expect(scrollTop()).toBe(0);
        rerender({ status: after(start, showMove) });
        expect(scrollTop()).toBe(120);
    });

    it('starts with the main action in every phase and ends with the hint', () => {
        const { rerender } = renderPanel({ current, status: after(start) });
        expectActions('Show the move', 'Hide hint');
        rerender({ status: after(start, showMove) });
        expectActions('Hide the move', 'Hint');
        rerender({ status: after(start, d4) });
        expectActions('Try again');
        rerender({ status: after(start, e4) });
        expectActions('Continue');
        // The next turn has no authored hint.
        rerender({ status: after(start, e4, next) });
        expectActions('Show the move');
    });

    const renderPlayable = (...events: LessonEvent[]) => {
        const statusAfter = (...sent: LessonEvent[]): PracticeStatus => {
            const status = after(...sent);
            if (status.kind === 'lesson') {
                status.send = (event) => rerender({ status: statusAfter(...sent, event) });
            }
            return status;
        };
        const { rerender } = renderPanel({ current, status: statusAfter(...events) });
    };

    it.each([
        { action: 'Continue', events: [start, e4] },
        { action: 'Try again', events: [start, d4] },
    ])('keeps the solution hidden after a double click on $action', ({ action, events }) => {
        renderPlayable(...events);
        fireEvent.click(button(action), { detail: 1 });
        fireEvent.click(button('Show the move'), { detail: 2 });
        expect(screen.queryByTestId('study-lesson-solution')).toBeNull();
        fireEvent.click(button('Show the move'), { detail: 1 });
        expect(screen.getByTestId('study-lesson-solution')).toBeVisible();
    });

    it('shows and hides the solution on every quick click within a turn', () => {
        renderPlayable(start, e4);
        fireEvent.click(button('Continue'), { detail: 1 });
        fireEvent.click(screen.getByTestId('study-lesson-actions'), { detail: 1 });
        fireEvent.click(button('Show the move'), { detail: 2 });
        expect(screen.getByTestId('study-lesson-solution')).toBeVisible();
        fireEvent.click(button('Hide the move'), { detail: 3 });
        expect(screen.queryByTestId('study-lesson-solution')).toBeNull();
        fireEvent.click(button('Show the move'), { detail: 4 });
        expect(screen.getByTestId('study-lesson-solution')).toBeVisible();
    });

    it('shows the requested move without its comment in place of the hint', () => {
        const status = after(start, hint, showMove);
        renderPanel({ current, status });
        const callout = screen.getByTestId('study-lesson-solution');
        expect(callout.textContent).toBe('1. e4');
        expect(callout.querySelector('svg')).not.toBeNull();
        expect(callout.previousElementSibling).toBe(screen.getByText('Start here.'));
        expect(screen.queryByTestId('study-lesson-hint')).toBeNull();
        expect(button('Hint')).toHaveAttribute('aria-expanded', 'false');
        expect(button('Hide the move')).toHaveAttribute('aria-expanded', 'true');
        expectOutsideScrollArea('Hide the move', callout);
        fireEvent.click(button('Hide the move'));
        expect(status.kind === 'lesson' && status.send).toHaveBeenCalledExactlyOnceWith(showMove);
    });

    it.each([
        {
            name: 'an annotated Black move',
            side: 'black',
            pgn: '1. e4 {White text.} e5! {[%dojoWrong Not this one.]} (1... c5 {Another day.}) *',
            events: [start, next, showMove],
            label: '1... e5!',
        },
        {
            name: 'a position with Black to move',
            side: 'black',
            pgn: '[SetUp "1"]\n[FEN "8/8/8/8/8/3k4/8/3K4 b - - 0 37"]\n\n37... Ke3 *',
            events: [start, showMove],
            label: '37... Ke3',
        },
        {
            name: 'a promotion',
            side: 'white',
            pgn: '[SetUp "1"]\n[FEN "8/P6k/8/8/8/8/8/K7 w - - 0 1"]\n\n1. a8=Q *',
            events: [start, showMove],
            label: '1. a8=Q',
        },
    ] as const)(
        'shows only the numbered move for $name without a comment',
        ({ side, pgn, events, label }) => {
            const played = readLesson(new Chess({ pgn }), { mode: 'lesson', side });
            renderPanel({ current, status: play(played, ...events) });
            expect(screen.getByTestId('study-lesson-solution').textContent).toBe(label);
        },
    );

    it.each([
        {
            kind: 'wrong',
            events: [start, hint, d4],
            content: 'Not that one. Try again.Try the other pawn.',
            action: 'Try again',
        },
        {
            kind: 'correct',
            events: [start, hint, e4],
            content: 'Correct.Central space.',
            action: 'Continue',
        },
        {
            kind: 'complete',
            events: [start, e4, next, nf3],
            content: 'Lesson completeWell played.',
            action: 'Next chapter',
        },
    ])(
        'shows a $kind result with an icon, a label and its text',
        ({ kind, events, content, action }) => {
            renderPanel({ current, status: after(...events) });
            const callout = screen.getByTestId(`study-lesson-${kind}`);
            expect(callout.textContent).toBe(content);
            expect(callout).toHaveClass('MuiAlert-outlined');
            expect(callout.querySelector('svg')).not.toBeNull();
            expect(callout.parentElement?.children).toHaveLength(1);
            expectOutsideScrollArea(action, callout);
        },
    );

    it('shows only the label while a wrong move without feedback is taken back', () => {
        renderPanel({ current, status: after(start, nf3) });
        expect(screen.getByTestId('study-lesson-wrong').textContent).toBe(
            'Not that one. Try again.',
        );
        expect(screen.getByTestId('study-lesson-actions')).toBeEmptyDOMElement();
    });

    it('hides chapter navigation throughout a lesson, including when Undo appears', () => {
        const expectNoArrows = () => {
            for (const id of ['study-prev', 'study-next', 'study-mark-next']) {
                expect(screen.queryByTestId(id)).toBeNull();
            }
        };
        const { props, rerender } = renderPanel({ current, status: after(start) });
        expectNoArrows();
        expect(screen.getByTestId('study-start-timer')).toBeVisible();
        expect(screen.getByTestId('study-mark-done')).toBeDisabled();
        expect(screen.getByTestId('study-text-settings')).toBeVisible();
        expect(screen.getByTestId('study-mode-switch')).toBeVisible();

        rerender({
            status: after(start, e4, next, nf3),
            isDone: true,
            mark: { canUndo: true, saving: false, onUndo: vi.fn() },
        });
        expectNoArrows();
        expect(screen.getByTestId('study-undo-mark')).toBeEnabled();
        fireEvent.click(button('Next chapter'));
        expect(props.onSelect).toHaveBeenCalledExactlyOnceWith(second);
    });
});

describe('StudyPanel in read mode', () => {
    it('keeps the move list and Prev, Done, Next before a mark', () => {
        const { props } = renderPanel({ status: undefined });
        expect(screen.getByTestId('pgn-text')).toBeInTheDocument();
        expect(screen.queryByTestId('study-solve-card')).toBeNull();
        expect(screen.getByTestId('study-prev')).toBeDisabled();
        expect(screen.getByTestId('study-mark-done')).toBeEnabled();
        expect(screen.getByTestId('study-next')).toBeEnabled();
        expect(screen.queryByTestId('study-undo-mark')).toBeNull();
        expect(screen.queryByTestId('study-mark-next')).toBeNull();
        fireEvent.click(screen.getByTestId('study-mode-solve'));
        expect(props.onSetMode).toHaveBeenCalledWith('solve');
    });

    it('identifies a completed chapter even after it can no longer be undone', () => {
        renderPanel({ status: undefined, isDone: true });
        expect(screen.getByRole('button', { name: 'Completed' })).toBeDisabled();
        expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
    });

    it('names both navigation actions and shows matching tooltips', async () => {
        const { rerender } = renderPanel({ status: undefined });
        const next = screen.getByRole('button', { name: 'Next' });
        expect(next).not.toHaveAttribute('title');
        fireEvent.mouseOver(next);
        expect(await screen.findByRole('tooltip', { name: 'Next' })).toBeVisible();
        fireEvent.mouseLeave(next);
        rerender({ current: second });
        const previous = screen.getByRole('button', { name: 'Previous' });
        expect(previous).not.toHaveAttribute('title');
        fireEvent.mouseOver(previous);
        expect(await screen.findByRole('tooltip', { name: 'Previous' })).toBeVisible();
    });

    it('disables Done while the mark is pending', () => {
        renderPanel({
            status: undefined,
            mark: { canUndo: false, saving: true, onUndo: vi.fn() },
        });
        expect(screen.getByTestId('study-mark-done')).toBeDisabled();
        expect(screen.queryByTestId('study-undo-mark')).toBeNull();
    });

    it('swaps Done for Undo and keeps Next beside it once marked', () => {
        const onUndo = vi.fn();
        const { props } = renderPanel({
            status: undefined,
            isDone: true,
            mark: { canUndo: true, saving: false, onUndo },
        });
        expect(screen.getByTestId('pgn-text')).toBeInTheDocument();
        expect(screen.queryByTestId('study-mark-done')).toBeNull();
        expect(screen.queryByTestId('study-next')).toBeNull();
        fireEvent.click(screen.getByTestId('study-undo-mark'));
        expect(onUndo).toHaveBeenCalledTimes(1);
        const next = screen.getByTestId('study-mark-next');
        expect(next).toHaveAccessibleName('Next');
        expect(next).toHaveTextContent(/^$/);
        fireEvent.click(next);
        expect(props.onSelect).toHaveBeenCalledWith(second);
    });

    it('disables Undo while the request is pending', () => {
        renderPanel({
            status: undefined,
            isDone: true,
            mark: { canUndo: true, saving: true, onUndo: vi.fn() },
        });
        expect(screen.getByTestId('study-undo-mark')).toBeDisabled();
        expect(screen.getByTestId('study-mark-next')).toBeEnabled();
    });

    it('offers Undo on the last item and keeps Next disabled', () => {
        renderPanel({
            current: second,
            status: undefined,
            isDone: true,
            mark: { canUndo: true, saving: false, onUndo: vi.fn() },
        });
        expect(screen.getByTestId('study-undo-mark')).toBeEnabled();
        expect(screen.queryByTestId('study-mark-next')).toBeNull();
        expect(screen.getByTestId('study-next')).toBeDisabled();
    });

    it('restores Done and Next after Undo', () => {
        const { rerender } = renderPanel({
            status: undefined,
            isDone: true,
            mark: { canUndo: true, saving: false, onUndo: vi.fn() },
        });
        expect(screen.getByTestId('study-undo-mark')).toBeVisible();
        rerender({ isDone: false, mark: { canUndo: false, saving: false, onUndo: vi.fn() } });
        expect(screen.queryByTestId('study-undo-mark')).toBeNull();
        expect(screen.queryByTestId('study-mark-next')).toBeNull();
        expect(screen.getByTestId('study-mark-done')).toBeEnabled();
        expect(screen.getByTestId('study-next')).toBeEnabled();
    });
});

describe('Reader text size', () => {
    beforeEach(() => {
        localStorage.clear();
        auth.user = { username: 'student' };
    });
    afterEach(() => localStorage.clear());

    const key = 'study.readerTextSize:student';
    const open = () => fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const slider = () => screen.getByRole<HTMLInputElement>('slider', { name: 'Text size' });
    const slide = (value: number) => fireEvent.change(slider(), { target: { value } });
    const readSize = () => screen.getByTestId('pgn-text').getAttribute('data-text-size');
    const cardSize = () =>
        screen
            .getByTestId('study-solve-card')
            .parentElement?.style.getPropertyValue('--reader-text-size');

    it.each([
        [390, '16'],
        [1280, '18'],
        [1920, '20'],
        [2560, '24'],
    ])('starts from a size that suits a %d px wide window', (width, size) => {
        const original = window.innerWidth;
        onTestFinished(() => happyDOM.setViewport({ width: original }));
        happyDOM.setViewport({ width });
        renderPanel({ status: undefined });
        expect(readSize()).toBe(size);
    });

    it('previews and stores the size in Read, and Reset restores the default', () => {
        renderPanel({ status: undefined });
        const automatic = readSize();
        open();
        expect(slider()).toHaveAttribute('min', '12');
        expect(slider()).toHaveAttribute('max', '32');
        slide(28);
        expect(readSize()).toBe('28');
        expect(screen.getByText('28 px')).toBeInTheDocument();
        expect(localStorage.getItem(key)).toBe('28');

        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
        expect(readSize()).toBe(automatic);
        expect(screen.getByText(`${automatic} px`)).toBeInTheDocument();
    });

    it('applies the same size to Solve without a mode switch', () => {
        localStorage.setItem(key, '24');
        renderPanel({ current: { ...first, offeredModes: [] } });
        expect(screen.queryByTestId('study-mode-switch')).toBeNull();
        expect(cardSize()).toBe('1.5rem');
        open();
        slide(32);
        expect(cardSize()).toBe('2rem');
    });

    it('keeps a separate size for each account', () => {
        localStorage.setItem(key, '30');
        localStorage.setItem('study.readerTextSize:other', '13');
        const { rerender } = renderPanel({ status: undefined });
        expect(readSize()).toBe('30');
        auth.user = { username: 'other' };
        rerender({});
        expect(readSize()).toBe('13');
    });

    it.each(['"large"', '11', '33'])('ignores the invalid stored size %s', (stored) => {
        renderPanel({ status: undefined });
        const automatic = readSize();
        cleanup();
        localStorage.setItem(key, stored);
        renderPanel({ status: undefined });
        expect(readSize()).toBe(automatic);
    });

    it.each<[string, Partial<StudyPanelProps>]>([
        ['Read', { status: undefined }],
        ['Solve', {}],
        ['Memorize', { current: { ...first, plan: { mode: 'memorize', side: 'white' } } }],
    ])('hides the hint setting and preserves it when resetting %s', (_, overrides) => {
        localStorage.setItem(key, '28');
        localStorage.setItem('study.alwaysShowHints:student', 'false');
        renderPanel(overrides);
        open();
        expect(screen.queryByRole('switch')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
        expect(localStorage.getItem(key)).toBe('null');
        expect(localStorage.getItem('study.alwaysShowHints:student')).toBe('false');
    });

    it('leaves Book to its own settings', () => {
        renderPanel({
            status: undefined,
            bookContent: <p>Chapter</p>,
            bookControls: <button>Book settings</button>,
        });
        expect(screen.getByRole('button', { name: 'Book settings' })).toBeVisible();
        expect(screen.queryByTestId('study-text-settings')).toBeNull();
    });
});

describe('Reader font and line spacing', () => {
    beforeEach(() => {
        localStorage.clear();
        auth.user = { username: 'student' };
    });
    afterEach(() => localStorage.clear());

    const shared = 'study.bookSettings:student';
    const save = (settings: object, username = 'student') =>
        localStorage.setItem(`study.bookSettings:${username}`, JSON.stringify(settings));
    const saved = () => JSON.parse(localStorage.getItem(shared) ?? '{}') as object;
    const open = () => fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const choose = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
    const pressed = () =>
        within(screen.getByRole('dialog', { name: 'Settings' }))
            .getAllByRole('button', { pressed: true })
            .map((button) => button.textContent);

    const pgn = '{Start here.} 1. e4 {[%dojoHint Fight for the center.]} *';
    const start = initialLessonState(
        readLesson(new Chess({ pgn }), { mode: 'lesson', side: 'white' }),
    );
    const lesson: PracticeStatus = {
        kind: 'lesson',
        state: reduceLesson(start, { type: 'start' }).state,
        send: vi.fn(),
        hasPrevious: false,
        review: vi.fn(),
    };

    it.each<[string, Partial<StudyPanelProps>, string[]]>([
        ['Lesson', { status: lesson }, ['Start here.', 'Hint', 'Fight for the center.']],
        [
            'Solve feedback',
            { status: { kind: 'wrong', toMove: 'white', feedback: 'Look for a fork.' } },
            ['White to move', 'Look for a fork.'],
        ],
    ])('applies the settings saved in Book to %s but not its buttons', (_, overrides, prose) => {
        save({ font: 'literata', spacing: 'loose', size: 30 });
        renderPanel(overrides);
        const texts = prose.map((text) => screen.getByText(text, { ignore: 'button' }));
        for (const text of texts) {
            expect(getComputedStyle(text).fontFamily).toContain('Reader Literata');
        }
        expect(getComputedStyle(texts[texts.length - 1]).lineHeight).toBe('2.1');
        for (const button of screen.getAllByRole('button')) {
            expect(getComputedStyle(button).fontFamily).not.toContain('Reader');
        }
    });

    it.each<[string, Partial<StudyPanelProps>]>([
        ['Read', { status: undefined }],
        ['Solve', {}],
        ['Lesson', { status: lesson }],
    ])('changes the shared settings from %s and keeps the Book size', (_, overrides) => {
        save({ font: 'literata', spacing: 'loose', size: 30 });
        renderPanel(overrides);
        open();
        expect(pressed()).toEqual(['Literata', 'Loose']);
        expect(screen.queryByRole('slider', { name: 'Text width' })).toBeNull();
        choose('Roboto');
        choose('Compact');
        expect(pressed()).toEqual(['Roboto', 'Compact']);
        expect(saved()).toEqual({ font: 'roboto', spacing: 'compact', size: 30 });
        expect(localStorage.getItem('study.readerTextSize:student')).toBeNull();
    });

    it('saves only the line spacing when no font is chosen', () => {
        renderPanel({ status: undefined });
        open();
        expect(pressed()).toEqual(['Roboto', 'Compact']);
        expect(localStorage.getItem(shared)).toBeNull();
        choose('Loose');
        expect(pressed()).toEqual(['Roboto', 'Loose']);
        expect(saved()).toEqual({ spacing: 'loose' });
    });

    it('clears the shared font and spacing on Reset and keeps the Book size and width', () => {
        save({ font: 'literata', spacing: 'loose', size: 30 });
        localStorage.setItem('study.bookWidth:student', '80');
        localStorage.setItem('study.readerTextSize:student', '14');
        renderPanel({ status: undefined });
        open();
        choose('Reset');
        expect(pressed()).toEqual(['Roboto', 'Compact']);
        expect(saved()).toEqual({ size: 30 });
        expect(localStorage.getItem('study.bookWidth:student')).toBe('80');
        expect(localStorage.getItem('study.readerTextSize:student')).toBe('null');
    });

    it('does not save a Book size when the font changes in Read', () => {
        renderPanel({ status: undefined });
        open();
        choose('Literata');
        expect(saved()).toEqual({ font: 'literata' });
        choose('Reset');
        expect(saved()).toEqual({});
    });

    it('switches the font and spacing with the account', () => {
        save({ font: 'literata', spacing: 'loose' });
        save({ font: 'roboto', spacing: 'compact' }, 'other');
        const { rerender } = renderPanel({ status: undefined });
        open();
        expect(pressed()).toEqual(['Literata', 'Loose']);
        auth.user = { username: 'other' };
        rerender({});
        expect(pressed()).toEqual(['Roboto', 'Compact']);
        choose('Regular');
        auth.user = { username: 'student' };
        rerender({});
        expect(pressed()).toEqual(['Literata', 'Loose']);
        expect(saved()).toEqual({ font: 'literata', spacing: 'loose' });
    });
});

describe('StudyPanel timer', () => {
    const onPolgarM3: Clock = { kind: 'running', taskId: 'polgar-m3', base: 0, since: 0 };
    const polgarM3 = {
        id: 'polgar-m3',
        name: 'Solve Polgar M3s through Problem {{count}}',
        shortName: 'Polgar M3s',
        sortPriority: '0',
    } as Requirement;
    const foreign: StudySessionState['timer'] = { kind: 'foreign' };
    const handedOff: StudySessionState['timer'] = { kind: 'handed-off' };
    const noFooterClock = () => {
        expect(screen.queryByTestId('study-pause-timer')).toBeNull();
        expect(screen.queryByTestId('study-start-timer')).toBeNull();
    };

    it.each([
        [foreign, 'Timer on another task'],
        [handedOff, 'Timing moved to another tab'],
    ] as const)(
        'opens the first notice, leaves its icon after Escape, and reopens on request',
        async (state, title) => {
            const s = elsewhere(state);
            const { rerender } = renderPanel({ session: s }, { ...timer, timerSeconds: 90 });
            const trigger = screen.getByTestId('study-timer-notice');
            const footer = screen.getByTestId('study-footer');
            expect(footer).toContainElement(trigger);
            expect(footer).not.toHaveTextContent('01:30');
            expect(screen.getByRole('dialog', { name: title })).toBeVisible();
            expect(s.onTimerNoticeShown).toHaveBeenCalled();
            fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
            await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
            rerender({ session: { ...s, timerNoticeShown: true } });
            expect(trigger).toHaveAttribute('aria-expanded', 'false');
            fireEvent.click(trigger);
            const dialog = screen.getByRole('dialog', { name: title });
            expect(dialog).toBeVisible();
            expect(within(dialog).queryByRole('alert')).toBeNull();
        },
    );

    it('keeps keyboard focus on the open action or closed icon when the notice changes', async () => {
        const { rerender } = renderPanel({ session: elsewhere(foreign) });
        const primary = screen.getByTestId('study-timer-switch');
        primary.focus();
        rerender({ session: elsewhere(handedOff, true) });
        const dialog = screen.getByRole('dialog', { name: 'Timing moved to another tab' });
        expect(within(dialog).getByRole('button', { name: 'Time here instead' })).toHaveFocus();

        fireEvent.keyDown(dialog, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(screen.getByRole('button', { name: 'Timing moved to another tab' })).toHaveFocus();
        rerender({ session: elsewhere(foreign, true) });
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.getByRole('button', { name: 'Timer on another task' })).toHaveFocus();
    });

    it('keeps focus inside the notice when the focused Keep action disappears', async () => {
        const { rerender } = renderPanel({ session: elsewhere(foreign) });
        screen.getByTestId('study-timer-keep').focus();
        rerender({ session: elsewhere(handedOff, true) });
        const dialog = screen.getByRole('dialog', { name: 'Timing moved to another tab' });
        await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    });

    it('offers to save the displayed time to the named task and start the timer here', () => {
        const s = elsewhere(foreign);
        renderPanel(
            { session: s },
            { ...timer, isRunning: true, clock: onPolgarM3, task: polgarM3, timerSeconds: 1_395 },
        );
        const notice = screen.getByRole('dialog', { name: 'Timer on another task' });
        expect(notice).toHaveTextContent(
            'Switching saves 23m to Polgar M3s and starts timing this task.',
        );
        noFooterClock();
        fireEvent.click(within(notice).getByRole('button', { name: 'Keep timing Polgar M3s' }));
        expect(screen.getByTestId('study-timer-notice')).toHaveAttribute('aria-expanded', 'false');
        expect(s.switchTimer).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId('study-timer-notice'));
        fireEvent.click(within(notice).getByRole('button', { name: 'Save and start timer' }));
        expect(s.switchTimer).toHaveBeenCalledTimes(1);
    });

    it('shows hours when the other task has run for at least an hour', () => {
        renderPanel(
            { session: elsewhere(foreign) },
            { ...timer, isRunning: true, clock: onPolgarM3, task: polgarM3, timerSeconds: 3_900 },
        );
        expect(screen.getByTestId('study-timer-other')).toHaveTextContent(
            'Switching saves 1h 5m to Polgar M3s',
        );
    });

    it('calls the other task "another task" before it has loaded', () => {
        renderPanel(
            { session: elsewhere(foreign) },
            { ...timer, isRunning: true, clock: onPolgarM3, timerSeconds: 120 },
        );
        expect(screen.getByTestId('study-timer-other')).toHaveTextContent(
            'Switching saves 2m to another task',
        );
        expect(screen.getByTestId('study-timer-keep')).toHaveAccessibleName(
            /^Keep timing another task$/,
        );
    });

    it('offers to switch without logging time when less than a minute has passed', () => {
        const s = elsewhere(foreign);
        renderPanel(
            { session: s },
            { ...timer, isRunning: true, clock: onPolgarM3, task: polgarM3, timerSeconds: 40 },
        );
        const notice = screen.getByRole('dialog', { name: 'Timer on another task' });
        expect(notice).toHaveTextContent(
            'The timer for Polgar M3s has run for less than a minute. Switching now discards that time.',
        );
        fireEvent.click(within(notice).getByRole('button', { name: 'Start timer here' }));
        expect(s.switchTimer).toHaveBeenCalledTimes(1);
    });

    it('prevents concurrent timer switches and reports a failed switch', async () => {
        const s = elsewhere(foreign);
        let reject!: (reason: unknown) => void;
        vi.mocked(s.switchTimer).mockReturnValue(
            new Promise<void>((_, rej) => {
                reject = rej;
            }),
        );
        renderPanel(
            { session: s },
            { ...timer, isRunning: true, clock: onPolgarM3, task: polgarM3, timerSeconds: 1_395 },
        );
        fireEvent.click(screen.getByTestId('study-timer-switch'));
        expect(screen.getByTestId('study-timer-switch')).toBeDisabled();
        fireEvent.click(screen.getByTestId('study-timer-switch'));
        expect(s.switchTimer).toHaveBeenCalledTimes(1);
        await act(async () => {
            reject(new Error('offline'));
            await Promise.resolve();
        });
        expect(screen.getByTestId('study-timer-switch')).toBeEnabled();
        expect(screen.getByTestId('error-snackbar')).toHaveTextContent('offline');
    });

    it('retains only the notice icon after the reader has seen the popover', () => {
        renderPanel(
            { session: elsewhere(foreign, true) },
            { ...timer, isRunning: true, clock: onPolgarM3, task: polgarM3, timerSeconds: 1_395 },
        );
        expect(screen.queryByTestId('study-timer-other')).toBeNull();
        noFooterClock();
        expect(screen.getByTestId('study-timer-notice')).toHaveAttribute('aria-expanded', 'false');
        expect(screen.getByTestId('study-mark-done')).toBeInTheDocument();
    });

    it('offers to move the timer back from another tab', () => {
        const s = elsewhere(handedOff);
        const onPolgar: Clock = { kind: 'running', taskId: 'polgar', base: 0, since: 0 };
        renderPanel(
            { session: s },
            { ...timer, isRunning: true, clock: onPolgar, timerSeconds: 90 },
        );
        expect(
            screen.getByRole('dialog', { name: 'Timing moved to another tab' }),
        ).toHaveAccessibleDescription(
            'The timer is running in another tab. It is not recording time here.',
        );
        noFooterClock();
        expect(screen.queryByTestId('study-timer-other')).toBeNull();
        fireEvent.click(screen.getByTestId('study-timer-take'));
        expect(s.takeOverTimer).toHaveBeenCalledTimes(1);
    });

    it('offers to pause a clock running without a task', () => {
        const taskless: Clock = { kind: 'running', taskId: '', base: 0, since: 0 };
        renderPanel({}, { ...timer, isRunning: true, clock: taskless, timerSeconds: 45 });
        expect(screen.getByTestId('study-pause-timer')).toHaveTextContent('00:45');
        expect(screen.queryByText(/^The timer is running on/)).toBeNull();
    });

    it('offers to resume a clock paused on this task', () => {
        const onPolgar: Clock = { kind: 'paused', taskId: 'polgar', seconds: 90 };
        renderPanel({}, { ...timer, clock: onPolgar, timerSeconds: 90 });
        const resume = screen.getByRole('button', { name: 'Resume timer (01:30)' });
        expect(resume).toHaveTextContent('01:30');
        fireEvent.click(resume);
        expect(timer.onStart).toHaveBeenCalledWith('polgar');
        expect(screen.queryByText(/^The timer is running on/)).toBeNull();
    });
});
