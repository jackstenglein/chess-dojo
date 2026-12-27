import { useApi } from '@/api/Api';
import { Game } from '@/database/game';
import { logger } from '@/logging/logger';
import {
    HOME_DIRECTORY_ID,
    MY_GAMES_DIRECTORY_ID,
} from '@jackstenglein/chess-dojo-common/src/database/directory';
import { useEffect, useState } from 'react';

/**
 * Returns whether the game is in its owner's My Games directory or any directory inside it.
 * Returns false until that is known. The parents of other directories have to be fetched, so
 * nothing is fetched if the game is directly in My Games.
 * @param game The game to check.
 * @param enabled Whether to check the game. If false, false is returned.
 */
export function useIsInMyGames(game: Game | undefined, enabled: boolean): boolean {
    const { listBreadcrumbs } = useApi();
    const [nestedKey, setNestedKey] = useState('');

    const owner = game?.owner ?? '';
    const myGames = `${owner}/${MY_GAMES_DIRECTORY_ID}`;
    const directories = (enabled && game?.directories) || [];
    const isDirect = directories.includes(myGames);

    // A string, so that the effect only runs again if the directories change.
    const key = isDirect
        ? ''
        : directories
              .filter((d) => d.startsWith(`${owner}/`) && d !== `${owner}/${HOME_DIRECTORY_ID}`)
              .sort((a, b) => a.localeCompare(b))
              .join(',');

    useEffect(() => {
        if (!key) {
            return;
        }

        let canceled = false;
        for (const directory of key.split(',')) {
            listBreadcrumbs({ owner, id: directory.slice(owner.length + 1), shared: false })
                .then((resp) => {
                    if (!canceled && resp.data[myGames]) {
                        setNestedKey(key);
                    }
                })
                .catch((err: unknown) => {
                    logger.error?.('Failed to check whether the game is in My Games: ', err);
                });
        }
        return () => {
            canceled = true;
        };
    }, [key, owner, myGames, listBreadcrumbs]);

    return isDirect || (key !== '' && nestedKey === key);
}
