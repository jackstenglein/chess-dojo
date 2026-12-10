import { Dispatch, SetStateAction } from 'react';
import { useLocalStorage } from 'usehooks-ts';

/**
 * A setting of the stats page that is kept in the browser, so a refresh shows
 * the page as it was left. Works like useState. A saved value that is no
 * longer one of the allowed ones (or, without a list, no longer of the same
 * type as the default) is ignored in favour of the default.
 */
export function useSetting<T>(
    name: string,
    initial: T,
    allowed?: readonly T[],
): [T, Dispatch<SetStateAction<T>>] {
    const [saved, setSaved] = useLocalStorage<T>(`adminStats.${name}`, initial);
    const valid = allowed ? allowed.includes(saved) : typeof saved === typeof initial;
    return [valid ? saved : initial, setSaved];
}
