import { SubscriptionStatus, User } from '@/database/user';
import { beforeEach, describe, expect, it } from 'vitest';
import { CourseEditor, newCourse, NewGame } from '../courseEditor';
import { createFakeCourseServer } from '../courseEditor/testing/fakeCourseServer';
import { allowSubscriberCourses } from '../courseEditor/testing/memberCourses';
import { previewMyGames } from './addMyGames';

beforeEach(allowSubscriberCourses);

const member = {
    username: 'member',
    displayName: 'Member',
    isAdmin: false,
    subscriptionStatus: SubscriptionStatus.Subscribed,
} as User;

function game(title: string, comment = ''): NewGame {
    return { pgn: `1. e4 ${comment ? `{ ${comment} } ` : ''}e5 *`, title, settings: {} };
}

function course() {
    const server = createFakeCourseServer();
    const made = newCourse(
        { api: server.api(() => member), user: member },
        { family: 'personal', name: 'From my games' },
    );
    if (!made.ok) throw new Error(made.error);
    const added = made.editor.apply({ type: 'addSection', name: 'Mine' });
    if (!added.ok || !added.created.section) throw new Error('no section');
    const filled = made.editor.apply({
        type: 'addItems',
        to: { section: added.created.section },
        games: [game('Already here')],
        untitled: 'Chapter',
    });
    if (!filled.ok) throw new Error('not filled');
    return { server, editor: made.editor, mine: added.created.section };
}

function outline(editor: CourseEditor) {
    return editor
        .getState()
        .outline.sections.map((section) => [section.name, section.items.map((i) => i.title)]);
}

const defaults = { mode: 'inherit', side: 'auto' } as const;

describe('previewMyGames', () => {
    it('adds loose games to the chosen section and a new section for each folder', async () => {
        const { editor, mine } = course();
        const plan = previewMyGames(
            editor,
            {
                loose: [game('Anand vs Carlsen')],
                sections: [
                    { name: 'Openings', games: [game('Tal vs Botvinnik')] },
                    {
                        name: 'Sicilian',
                        games: [game('Fischer vs Spassky'), game('Kasparov vs Karpov')],
                    },
                ],
            },
            { section: mine, name: 'Mine' },
            defaults,
            'Chapter',
        );
        if (!plan.ok) throw new Error(plan.error.kind);
        const result = await plan.confirm();
        expect(result.ok && result.items).toHaveLength(4);
        expect(outline(editor)).toEqual([
            ['Mine', ['Already here', 'Anand vs Carlsen']],
            ['Openings', ['Tal vs Botvinnik']],
            ['Sicilian', ['Fischer vs Spassky', 'Kasparov vs Karpov']],
        ]);
    });

    it('starts the new section for loose games before the folder sections', async () => {
        const { editor } = course();
        const plan = previewMyGames(
            editor,
            {
                loose: [game('Anand vs Carlsen')],
                sections: [{ name: 'Openings', games: [game('Tal vs Botvinnik')] }],
            },
            { name: 'Loose games' },
            defaults,
            'Chapter',
        );
        if (!plan.ok) throw new Error(plan.error.kind);
        expect((await plan.confirm()).ok).toBe(true);
        expect(outline(editor)).toEqual([
            ['Mine', ['Already here']],
            ['Loose games', ['Anand vs Carlsen']],
            ['Openings', ['Tal vs Botvinnik']],
        ]);
    });

    it('starts no section for loose games when only folders were checked', async () => {
        const { editor } = course();
        const plan = previewMyGames(
            editor,
            { loose: [], sections: [{ name: 'Openings', games: [game('Tal vs Botvinnik')] }] },
            { name: 'Unused' },
            defaults,
            'Chapter',
        );
        if (!plan.ok) throw new Error(plan.error.kind);
        expect((await plan.confirm()).ok).toBe(true);
        expect(outline(editor).map(([name]) => name)).toEqual(['Mine', 'Openings']);
    });

    it('keeps a folder together in a new part while adding loose games to the current course', async () => {
        const { editor, mine, server } = course();
        expect(await editor.flush()).toEqual({ status: 'saved' });
        const before = outline(editor);
        const plan = previewMyGames(
            editor,
            {
                loose: [game('Big loose', 'x'.repeat(250_000))],
                sections: [
                    {
                        name: 'Openings',
                        games: [game('Small'), game('Big folder', 'y'.repeat(200_000))],
                    },
                ],
            },
            { section: mine, name: 'Mine' },
            defaults,
            'Chapter',
            [],
        );
        if (!plan.ok) throw new Error(plan.error.kind);
        expect(plan.parts.map((part) => part.count)).toEqual([1, 2]);
        expect(outline(editor)).toEqual(before);
        expect((await plan.confirm()).ok).toBe(true);
        const second = server.stored(plan.parts[1].ref.type, plan.parts[1].ref.id);
        expect(second?.chapters?.map((chapter) => chapter.name)).toEqual(['Openings']);
        expect(outline(editor)).toEqual([['Mine', ['Already here', 'Big loose']]]);
    });
});
