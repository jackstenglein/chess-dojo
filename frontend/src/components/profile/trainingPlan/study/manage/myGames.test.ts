import { GameInfo } from '@/database/game';
import { describe, expect, it } from 'vitest';
import {
    createMyGamesSource,
    gameName,
    MyGamesImport,
    MyGamesPick,
    readMyGames,
    rowsOf,
    uploadsFolder,
} from './myGames';
import { myGamesFixture } from './testMyGames';

const { directories, pgns } = myGamesFixture('author', [
    {
        folder: 'f-open',
        name: 'Openings',
        entries: [
            {
                folder: 'f-sic',
                name: 'Sicilian',
                entries: [
                    { game: 'g5', players: ['Fischer', 'Spassky'] },
                    { game: 'g6', players: ['Kasparov', 'Karpov'] },
                ],
            },
            { game: 'g4', players: ['Tal', 'Botvinnik'] },
        ],
    },
    {
        folder: 'f-holder',
        name: 'Holder',
        entries: [
            {
                folder: 'f-inner',
                name: 'Inner',
                entries: [{ game: 'g7', players: ['Lasker', 'Capablanca'] }],
            },
        ],
    },
    { folder: 'f-empty', name: 'Empty', entries: [] },
    { game: 'g1', players: ['Anand', 'Carlsen'] },
    { game: 'g2', players: ['Polgar', 'Kasparov'] },
    { game: 'g3', players: ['Broken', 'Game'], pgn: '[White "Broken"]\n\n1. e4 e5 2. Ke3 *' },
    { game: 'g8', players: ['Garbled', 'Text'], pgn: '1. e4 ((( *' },
]);

function folderOf(id: string) {
    const directory = directories.get(id);
    if (!directory) throw new Error(`no folder ${id}`);
    return directory;
}

/** Select a row by the folder IDs along its path, starting at the root. */
function pick(path: string[], itemId: string): MyGamesPick {
    let parent = folderOf('home');
    const place: number[] = [];
    for (const id of path) {
        place.push(rowsOf(parent).findIndex((row) => row.id === id));
        parent = folderOf(id);
    }
    const index = rowsOf(parent).findIndex(
        (row) => row.id === itemId || row.id.endsWith(`/${itemId}`),
    );
    const row = rowsOf(parent)[index];
    if (!row) throw new Error(`no row ${itemId}`);
    place.push(index);
    return row.type === 'DIRECTORY'
        ? { kind: 'folder', id: row.id, name: row.metadata.name, place, ancestors: path }
        : { kind: 'game', game: row.metadata, place, ancestors: path };
}

const source = createMyGamesSource(
    (id) => Promise.resolve(folderOf(id)),
    ({ id }) => Promise.resolve(pgns.get(id) ?? ''),
);

function titles(read: MyGamesImport) {
    return {
        loose: read.loose.map((game) => game.title),
        sections: read.sections.map((section) => [section.name, section.games.map((g) => g.title)]),
    };
}

describe('rowsOf', () => {
    it('lists folders before games, each in the folder order, once', () => {
        const home = folderOf('home');
        const doubled = { ...home, itemIds: [...home.itemIds, 'f-open', 'missing'] };
        expect(rowsOf(doubled).map((row) => row.id)).toEqual([
            'f-open',
            'f-holder',
            'f-empty',
            '1500-1600/g1',
            '1500-1600/g2',
            '1500-1600/g3',
            '1500-1600/g8',
        ]);
    });
});

describe('readMyGames', () => {
    it('reads checked games in the order of the tree and names them like an upload', async () => {
        const read = await readMyGames([pick([], 'g2'), pick([], 'g1')], true, source);
        expect(titles(read)).toEqual({
            loose: ['Anand vs Carlsen', 'Polgar vs Kasparov'],
            sections: [],
        });
        expect(read.problems).toEqual([]);
    });

    it('makes a section of each folder and of each subfolder, leaving out folders without games', async () => {
        const read = await readMyGames(
            [pick([], 'f-open'), pick([], 'f-holder'), pick([], 'f-empty'), pick([], 'g1')],
            true,
            source,
        );
        expect(titles(read)).toEqual({
            loose: ['Anand vs Carlsen'],
            sections: [
                ['Openings', ['Tal vs Botvinnik']],
                ['Sicilian', ['Fischer vs Spassky', 'Kasparov vs Karpov']],
                ['Inner', ['Lasker vs Capablanca']],
            ],
        });
    });

    it('puts every game into one list in the order of the tree without sections', async () => {
        const read = await readMyGames([pick([], 'g1'), pick([], 'f-open')], false, source);
        expect(titles(read)).toEqual({
            loose: [
                'Tal vs Botvinnik',
                'Fischer vs Spassky',
                'Kasparov vs Karpov',
                'Anand vs Carlsen',
            ],
            sections: [],
        });
    });

    it('takes a game or subfolder checked inside a checked folder only once', async () => {
        const read = await readMyGames(
            [
                pick(['f-open'], 'g4'),
                pick(['f-open'], 'f-sic'),
                pick(['f-open', 'f-sic'], 'g5'),
                pick([], 'f-open'),
            ],
            true,
            source,
        );
        expect(titles(read)).toEqual({
            loose: [],
            sections: [
                ['Openings', ['Tal vs Botvinnik']],
                ['Sicilian', ['Fischer vs Spassky', 'Kasparov vs Karpov']],
            ],
        });
    });

    it.each([false, true])(
        'imports a game found through two folders only once with sections %s',
        async (split) => {
            const shared = folderOf('f-open').items['1500-1600/g4'];
            const alsoIn = folderOf('f-inner');
            const overlapping = createMyGamesSource(
                (id) =>
                    Promise.resolve(
                        id === alsoIn.id
                            ? {
                                  ...alsoIn,
                                  items: { ...alsoIn.items, [shared.id]: shared },
                                  itemIds: [...alsoIn.itemIds, shared.id],
                              }
                            : folderOf(id),
                    ),
                ({ id }) => Promise.resolve(pgns.get(id) ?? ''),
            );
            const result = await readMyGames(
                [pick([], 'f-open'), pick([], 'f-holder')],
                split,
                overlapping,
            );
            expect(titles(result)).toEqual(
                split
                    ? {
                          loose: [],
                          sections: [
                              ['Openings', ['Tal vs Botvinnik']],
                              ['Sicilian', ['Fischer vs Spassky', 'Kasparov vs Karpov']],
                              ['Inner', ['Lasker vs Capablanca']],
                          ],
                      }
                    : {
                          loose: [
                              'Tal vs Botvinnik',
                              'Fischer vs Spassky',
                              'Kasparov vs Karpov',
                              'Lasker vs Capablanca',
                          ],
                          sections: [],
                      },
            );
        },
    );

    it('keeps every game of a 240-game folder in folder order', async () => {
        const names = Array.from({ length: 240 }, (_, i) => 'Player ' + String(i + 1));
        const tree = myGamesFixture('author', [
            {
                folder: 'many',
                name: 'Training games',
                entries: names.map((name) => ({ game: name, players: [name, 'Black'] })),
            },
        ]);
        const folder = tree.directories.get('many');
        if (!folder) throw new Error('missing fixture folder');
        const read = await readMyGames(
            [{ kind: 'folder', id: 'many', name: 'Training games', place: [0], ancestors: [] }],
            true,
            createMyGamesSource(
                () => Promise.resolve(folder),
                ({ id }) => Promise.resolve(tree.pgns.get(id) ?? ''),
            ),
        );
        expect(titles(read)).toEqual({
            loose: [],
            sections: [['Training games', names.map((name) => name + ' vs Black')]],
        });
        expect(read.problems).toEqual([]);
    });

    it('lists games and folders that cannot be read and still offers the others', async () => {
        const failing = createMyGamesSource(
            (id) =>
                id === 'f-holder'
                    ? Promise.reject(new Error('503'))
                    : Promise.resolve(folderOf(id)),
            ({ id }) =>
                id === 'g2'
                    ? Promise.reject(new Error('404'))
                    : Promise.resolve(pgns.get(id) ?? ''),
        );
        const read = await readMyGames(
            ['g1', 'g2', 'g3', 'g8', 'f-holder'].map((id) => pick([], id)),
            true,
            failing,
        );
        expect(titles(read).loose).toEqual(['Anand vs Carlsen']);
        expect(read.problems).toEqual([
            { name: 'Holder', kind: 'unloadable' },
            { name: 'Polgar vs Kasparov', kind: 'unloadable' },
            { name: 'Broken vs Game', kind: 'cutShort', readMoves: 2 },
            { name: 'Garbled vs Text', kind: 'unreadable' },
        ]);
    });

    it('reports the folders first, then each game read out of the total', async () => {
        const progress: unknown[] = [];
        await readMyGames([pick([], 'f-open'), pick([], 'g1')], true, source, (step) =>
            progress.push(step),
        );
        expect(progress[0]).toEqual({ phase: 'folders' });
        expect(progress.slice(1)).toEqual([
            { phase: 'games', done: 0, total: 4 },
            { phase: 'games', done: 1, total: 4 },
            { phase: 'games', done: 2, total: 4 },
            { phase: 'games', done: 3, total: 4 },
            { phase: 'games', done: 4, total: 4 },
        ]);
    });
});

describe('createMyGamesSource', () => {
    const game = (id: string) => ({
        cohort: '1500-1600',
        id,
        owner: 'author',
        createdAt: '',
        white: 'A',
        black: 'B',
    });

    it('fetches each game once and at most four at a time', async () => {
        const fetched: string[] = [];
        let open = 0;
        let most = 0;
        const { game: read } = createMyGamesSource(folderOf as never, async ({ id }) => {
            fetched.push(id);
            open++;
            most = Math.max(most, open);
            await new Promise((resolve) => setTimeout(resolve, 1));
            open--;
            return '1. e4 *';
        });
        const ids = Array.from({ length: 10 }, (_, i) => `g${i}`);
        await Promise.all([...ids, ...ids].map((id) => read(game(id))));
        expect(fetched).toEqual(ids);
        expect(most).toBe(4);
    });

    it('skips superseded queued games and shares the reads the final selection still needs', async () => {
        const active = Promise.withResolvers<undefined>();
        const firstFour = Promise.withResolvers<undefined>();
        const middleQueued = Promise.withResolvers<undefined>();
        const fetched: string[] = [];
        let running = 0;
        let peak = 0;
        const source = createMyGamesSource(
            () => Promise.resolve(folderOf('home')),
            async ({ id }) => {
                fetched.push(id);
                running++;
                peak = Math.max(peak, running);
                if (fetched.length === 4) firstFour.resolve(undefined);
                await active.promise;
                running--;
                return '[White "' + id + '"]\n[Black "Opponent"]\n\n1. e4 *';
            },
        );
        const picks = (ids: string[]): MyGamesPick[] =>
            ids.map((id, i) => ({
                kind: 'game',
                game: game(id),
                place: [i],
                ancestors: [],
            }));
        const a = new AbortController();
        const b = new AbortController();
        const first = readMyGames(
            picks(['a1', 'a2', 'a3', 'a4']),
            false,
            source,
            undefined,
            a.signal,
        );
        await firstFour.promise;
        a.abort();
        const middle = readMyGames(
            picks(['b1', 'b2', 'b3', 'b4']),
            false,
            source,
            (step) => {
                if (step.phase === 'games') middleQueued.resolve(undefined);
            },
            b.signal,
        );
        await middleQueued.promise;
        b.abort();
        const final = readMyGames(picks(['a1', 'b2', 'c']), false, source);
        const stopped = Promise.allSettled([first, middle]);
        active.resolve(undefined);
        expect(titles(await final).loose).toEqual([
            'a1 vs Opponent',
            'b2 vs Opponent',
            'c vs Opponent',
        ]);
        await stopped;
        expect(fetched).toEqual(['a1', 'a2', 'a3', 'a4', 'b2', 'c']);
        expect(peak).toBe(4);
    });

    it('fetches a game again after a failed fetch', async () => {
        let calls = 0;
        const { game: read } = createMyGamesSource(folderOf as never, () =>
            ++calls === 1 ? Promise.reject(new Error('down')) : Promise.resolve('1. e4 *'),
        );
        expect((await read(game('g'))).ok).toBe(false);
        expect((await read(game('g'))).ok).toBe(true);
        expect(calls).toBe(2);
    });

    it('fetches each folder once, and again after a failed fetch', async () => {
        const fetched: string[] = [];
        const { folder } = createMyGamesSource(
            (id) => {
                fetched.push(id);
                return fetched.length === 1
                    ? Promise.reject(new Error('down'))
                    : Promise.resolve(folderOf(id));
            },
            () => Promise.resolve(''),
        );
        await expect(folder('f-open')).rejects.toThrow('down');
        await folder('f-open');
        await folder('f-open');
        expect(fetched).toEqual(['f-open', 'f-open']);
    });
});

describe('uploadsFolder', () => {
    it('lists every uploaded game as a game row, in the order the list gave them', () => {
        const info = (id: string, white: string, black: string) =>
            ({
                cohort: '1500-1600',
                id,
                owner: 'author',
                createdAt: '2026-11-01T00:00:00Z',
                date: '2026.11.01',
                headers: { White: white, Black: black, WhiteElo: '1550', Result: '1-0' },
            }) as unknown as GameInfo;
        const rows = rowsOf(
            uploadsFolder('author', [
                info('u2', 'Tal', 'Botvinnik'),
                info('u1', 'Anand', 'Carlsen'),
            ]),
        );
        expect(
            rows.map((row) => (row.type === 'DIRECTORY' ? row.id : gameName(row.metadata))),
        ).toEqual(['Tal vs Botvinnik', 'Anand vs Carlsen']);
        expect(rows[0].metadata).toMatchObject({
            cohort: '1500-1600',
            id: 'u2',
            whiteElo: '1550',
            result: '1-0',
        });
    });
});
