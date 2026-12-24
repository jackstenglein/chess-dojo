import type { CustomTask, Requirement } from '@/database/requirement';
import { itemsOf, type StudyBook, type StudyItem } from './book';
import type { MilestoneText } from './courseEditor';
import { type BookMapping, countsItems } from './selectors';

export interface Milestone extends MilestoneText {
    id: string;
    mode: 'chapter' | 'section';
    title: string;
    items: StudyItem[];
    /** Absent when the member's progress cannot be attributed to these items. */
    done?: number;
    next?: StudyItem;
}

export interface MilestoneModel {
    milestones: Milestone[];
    current: number;
    completed?: number;
    next?: StudyItem;
}

export function hasMilestonePath(book: StudyBook): boolean {
    return book.chapters.length > 0 && book.chapters.every((chapter) => chapter.milestones);
}

export interface TaskMilestoneProgress {
    task: Requirement | CustomTask;
    mapping: BookMapping;
    currentCount: number;
}

export function taskMilestonePath(
    book: StudyBook,
    { task, mapping, currentCount }: TaskMilestoneProgress,
    done: ReadonlySet<string>,
    historyComplete: boolean,
): (MilestoneModel & { needsHistory: boolean }) | undefined {
    if (!hasMilestonePath(book)) return undefined;
    const count = Math.max(0, currentCount - mapping.startCount);
    const items = itemsOf(book);
    const countedItems = countsItems(task, mapping) && count <= items.length;
    const canIdentify = mapping.mapped || count === 0;
    const known =
        canIdentify || (countedItems && items.filter((item) => done.has(item.key)).length >= count);
    const path = buildMilestones(
        book,
        historyComplete ? done : undefined,
        known ? 'all' : 'confirmed',
    );
    return path && { ...path, needsHistory: !historyComplete && (canIdentify || countedItems) };
}

/** Pass only the material visible to this cohort, in reading order. */
export function buildMilestones(
    book: StudyBook,
    marks?: ReadonlySet<string>,
    states: 'all' | 'confirmed' = 'all',
): MilestoneModel | undefined {
    if (!hasMilestonePath(book)) return undefined;
    const milestones: Milestone[] = [];
    function add(
        id: string,
        mode: Milestone['mode'],
        title: string,
        items: StudyItem[],
        text?: MilestoneText,
    ) {
        const done = marks && items.filter((item) => marks.has(item.key)).length;
        milestones.push({
            id,
            mode,
            title,
            items,
            description: text?.description ?? '',
            tasks: text?.tasks ?? '',
            done: states === 'all' || done === items.length ? done : undefined,
            next:
                marks && states === 'all' ? items.find((item) => !marks.has(item.key)) : undefined,
        });
    }
    for (const section of book.chapters) {
        const config = section.milestones;
        if (config?.mode === 'section' && section.items.length) {
            add(config.id, 'section', section.name, section.items, config.text);
        } else if (config?.mode === 'chapter') {
            for (const item of section.items) {
                if (item.kind === 'canonical')
                    add(item.key, 'chapter', item.name, [item], item.milestone);
            }
        }
    }
    if (!milestones.length) return undefined;
    const current = milestones.findIndex((m) => m.next);
    const completed = milestones.filter((m) => m.done === m.items.length).length;
    return {
        milestones,
        current,
        completed:
            marks && (states === 'all' || completed === milestones.length) ? completed : undefined,
        next: milestones[current]?.next,
    };
}
