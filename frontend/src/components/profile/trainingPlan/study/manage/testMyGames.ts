import {
    Directory,
    DirectoryItem,
    DirectoryItemTypes,
    DirectoryVisibility,
} from '@jackstenglein/chess-dojo-common/src/database/directory';

export type FixtureEntry =
    | { folder: string; name: string; entries: FixtureEntry[] }
    | { game: string; players: [string, string]; pgn?: string };

const STAMP = '2026-11-28T00:00:00.000Z';

function gameItem(owner: string, id: string, [white, black]: [string, string]): DirectoryItem {
    return {
        type: DirectoryItemTypes.OWNED_GAME,
        id: `1500-1600/${id}`,
        metadata: { cohort: '1500-1600', id, owner, createdAt: STAMP, white, black },
    };
}

/**
 * Build directories and PGNs in the API's format. For games without a `pgn`, supply a short
 * legal game between the named players.
 */
export function myGamesFixture(owner: string, entries: FixtureEntry[]) {
    const directories = new Map<string, Directory>();
    const pgns = new Map<string, string>();
    const visit = (id: string, parent: string, name: string, children: FixtureEntry[]) => {
        const items: DirectoryItem[] = children.map((entry) => {
            if ('folder' in entry) {
                visit(entry.folder, id, entry.name, entry.entries);
                return {
                    type: DirectoryItemTypes.DIRECTORY,
                    id: entry.folder,
                    metadata: {
                        name: entry.name,
                        visibility: DirectoryVisibility.PRIVATE,
                        createdAt: STAMP,
                        updatedAt: STAMP,
                    },
                };
            }
            const [white, black] = entry.players;
            pgns.set(
                entry.game,
                entry.pgn ?? `[White "${white}"]\n[Black "${black}"]\n[Result "*"]\n\n1. e4 e5 *`,
            );
            return gameItem(owner, entry.game, entry.players);
        });
        directories.set(id, {
            owner,
            id,
            parent,
            name,
            visibility: DirectoryVisibility.PRIVATE,
            createdAt: STAMP,
            updatedAt: STAMP,
            items: Object.fromEntries(items.map((item) => [item.id, item])),
            itemIds: items.map((item) => item.id),
        });
    };
    visit('home', '00000000-0000-0000-0000-000000000000', 'Home', entries);
    return { directories, pgns };
}
