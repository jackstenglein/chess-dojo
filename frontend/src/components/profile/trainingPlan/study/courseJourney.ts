import { type StudyBook, type StudyItem } from './book';
import { contentsParts, type ContentsStudy } from './courseContents';
import { buildMilestones, taskMilestonePath } from './milestoneModel';

export interface JourneyStage {
    type: 'section' | 'milestone';
    title: string;
    items: StudyItem[];
    done?: number;
    description?: string;
    tasks?: string;
}

export function journeyStages(
    book: StudyBook,
    session: ContentsStudy['session'],
    courseTitle: string,
) {
    const authoredBook = {
        ...book,
        chapters: book.chapters.filter((section) => section.milestones),
    };
    const path = session
        ? taskMilestonePath(
              authoredBook,
              session,
              session.done,
              session.historyStatus === 'complete',
          )
        : buildMilestones(authoredBook);
    const milestones = new Map(path?.milestones.map((step) => [step.items[0].key, step]));
    const stages: JourneyStage[] = [];
    const parts = contentsParts(book, courseTitle);
    if (!milestones.size && parts.every((part) => part.groups.every((group) => !group.name))) {
        return stages;
    }
    for (const course of parts) {
        for (const group of course.groups) {
            let start = 0;
            while (start < group.items.length) {
                const step = milestones.get(group.items[start].key);
                let end = start + (step?.items.length ?? 1);
                if (!step && group.name) {
                    while (end < group.items.length && !milestones.has(group.items[end].key)) end++;
                }
                const items = step?.items ?? group.items.slice(start, end);
                const type =
                    step &&
                    (step.mode === 'chapter' ||
                        (step.items.length === 1 && step.title === step.items[0].name))
                        ? 'milestone'
                        : 'section';
                stages.push({
                    type,
                    title: step?.title ?? group.name ?? items[0].name,
                    items,
                    description: step?.description,
                    tasks: step?.tasks,
                    done: step
                        ? step.done
                        : session?.historyStatus === 'complete'
                          ? items.filter((i) => session.done.has(i.key)).length
                          : undefined,
                });
                start = end;
            }
        }
    }
    return stages;
}
