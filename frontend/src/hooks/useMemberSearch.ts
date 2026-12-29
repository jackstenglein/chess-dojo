import { searchUsers } from '@/api/userApi';
import { User } from '@jackstenglein/chess-dojo-common/src/database/user';
import { useEffect, useState } from 'react';

const SEARCH_DELAY_MS = 300;

/**
 * Searches the members by any of their names while the user is typing.
 * @param query What the user typed.
 * @returns The members found for the query.
 */
export function useMemberSearch(query: string): User[] {
    const [found, setFound] = useState<{ typed: string; users: User[] }>();
    const typed = query.trim();

    useEffect(() => {
        if (!typed) {
            return;
        }
        let canceled = false;
        const timer = setTimeout(() => {
            void searchUsers(typed, ['all'])
                .catch(() => [])
                .then((users) => {
                    if (!canceled) {
                        setFound({ typed, users });
                    }
                });
        }, SEARCH_DELAY_MS);
        return () => {
            canceled = true;
            clearTimeout(timer);
        };
    }, [typed]);

    return typed && found ? found.users : [];
}
