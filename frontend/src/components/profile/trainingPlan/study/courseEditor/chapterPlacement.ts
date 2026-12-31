import type { ItemId, SectionId } from './model';

interface OrderedChapter {
    id: ItemId;
    section: SectionId;
}

/** At each position, the length of the longest increasing subsequence ending there. */
function increasingLengths(positions: number[]): number[] {
    const smallestEnd: number[] = [];
    return positions.map((position) => {
        let low = 0;
        let high = smallestEnd.length;
        while (low < high) {
            const mid = Math.floor((low + high) / 2);
            if (smallestEnd[mid] < position) low = mid + 1;
            else high = mid;
        }
        smallestEnd[low] = position;
        return low + 1;
    });
}

/**
 * Find chapters that move in at least one shortest sequence of moves between the original and
 * saved orders.
 */
export function possiblyMovedChapters(
    original: readonly OrderedChapter[],
    saved: readonly OrderedChapter[],
): Set<ItemId> {
    const moved = new Set<ItemId>();
    const origins = new Map(original.map(({ id, section }, index) => [id, { section, index }]));
    const sections = new Map<SectionId, number[]>();
    for (const { id, section } of saved) {
        const from = origins.get(id);
        if (!from) continue;
        if (from.section !== section) {
            moved.add(id);
        } else {
            const positions = sections.get(section);
            if (positions) positions.push(from.index);
            else sections.set(section, [from.index]);
        }
    }

    for (const positions of sections.values()) {
        // An increasing subsequence of original indices preserves that chapter order in both versions.
        const ending = increasingLengths(positions);
        const starting = increasingLengths(positions.map((index) => -index).reverse()).reverse();
        const longest = ending.reduce((max, length) => Math.max(max, length), 0);
        const choices = new Array<number>(longest + 1).fill(0);
        for (const [i, rank] of ending.entries()) {
            if (rank + starting[i] - 1 === longest) choices[rank]++;
        }
        // Only the sole candidate for a rank belongs to every longest common subsequence.
        for (const [i, rank] of ending.entries()) {
            if (rank + starting[i] - 1 < longest || choices[rank] > 1) {
                moved.add(original[positions[i]].id);
            }
        }
    }
    return moved;
}

/** A chapter's position changes when it changes sections or crosses a surviving sibling. */
export function placementChanged(
    item: ItemId,
    before: readonly OrderedChapter[],
    after: readonly OrderedChapter[],
): boolean {
    const from = before.findIndex((chapter) => chapter.id === item);
    const to = after.findIndex((chapter) => chapter.id === item);
    if (from < 0 || to < 0) return false;
    const section = before[from].section;
    if (section !== after[to].section) return true;

    const previouslyAhead = new Map<ItemId, boolean>();
    before.forEach((chapter, index) => {
        if (chapter.section === section) previouslyAhead.set(chapter.id, index < from);
    });
    return after.some((chapter, index) => {
        const ahead = previouslyAhead.get(chapter.id);
        const nowAhead = index < to;
        return chapter.section === section && ahead !== undefined && ahead !== nowAhead;
    });
}
