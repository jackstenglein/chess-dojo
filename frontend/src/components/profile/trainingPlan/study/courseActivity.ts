import { itemsOf } from './book';
import type { ContentsStudy } from './courseContents';

export function courseActivity({
    book,
    workedOn,
    session,
}: Pick<ContentsStudy, 'book' | 'workedOn' | 'session'>) {
    const items = itemsOf(book);
    const count = session ? Math.max(0, session.currentCount - session.mapping.startCount) : 0;
    const total = session ? Math.max(0, session.totalCount - session.mapping.startCount) : 0;
    const started = Boolean(
        items.some((item) => workedOn.has(item.key)) ||
        count ||
        session?.minutesSpent ||
        session?.lastStudy ||
        (session && items.some((item) => session.done.has(item.key))),
    );
    return { items, started, count, total };
}
