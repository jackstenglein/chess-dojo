import { GameInfo, GameKey, PgnHeaders } from '@/database/game';
import { CanonicalItem } from './book';

/** Identifies the original study item. */
export const STUDY_ITEM_HEADER = 'StudyItem';

/** A short username hash identifies the owner without a lookup. */
export const STUDY_STAMP_HEADER = 'StudyStamp';

/** The Share tab reads the export flag from the copy without fetching the course. */
export const STUDY_EXPORT_HEADER = 'StudyExport';

export function isWorkingCopy(headers: PgnHeaders | undefined): boolean {
    return !!headers?.[STUDY_ITEM_HEADER];
}

export function exportAllowed(headers: PgnHeaders | undefined): boolean {
    return headers?.[STUDY_EXPORT_HEADER] !== 'false';
}

/** Outside the course, the copy's header determines whether the student can export it. */
export function exportBlocked(
    config: { disableExport?: boolean } | undefined,
    headers: PgnHeaders | undefined,
): boolean {
    return config?.disableExport ?? (isWorkingCopy(headers) && !exportAllowed(headers));
}

/** The first twelve hex digits of sha256(text). */
export async function shortHash(text: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest).slice(0, 6))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
}

export function studyStamp(username: string): Promise<string> {
    return shortHash(username);
}

export function copyHeaders(item: CanonicalItem, stamp: string): Record<string, string> {
    return {
        [STUDY_ITEM_HEADER]: item.key,
        [STUDY_STAMP_HEADER]: stamp,
        [STUDY_EXPORT_HEADER]: item.allowExport ? 'true' : 'false',
    };
}

/** Map each study item key to the working copy in the student's games list. */
export function findCopies(games: GameInfo[]): Map<string, GameKey> {
    const copies = new Map<string, GameKey>();
    for (const game of games) {
        const key = game.headers[STUDY_ITEM_HEADER];
        if (key && !copies.has(key)) {
            copies.set(key, { cohort: game.cohort, id: game.id });
        }
    }
    return copies;
}
