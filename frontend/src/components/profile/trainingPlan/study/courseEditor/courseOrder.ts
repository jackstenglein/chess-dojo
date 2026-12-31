import type { CourseOutline, ItemId, ItemView, SectionId, SectionView } from './model';

/**
 * Material order identifies the course behind each local ID. Only the displayed placement
 * changes. Each game keeps its original reader key, plan and settings.
 */
export function orderedSections(outlines: readonly CourseOutline[]): SectionView[] {
    const sections = outlines.flatMap((outline, part) =>
        outline.sections.map((section) => ({
            ...section,
            id: `${part}:${section.id}` as SectionId,
            items: section.items.map((item) => ({
                ...item,
                id: `${part}:${item.id}` as ItemId,
            })),
        })),
    );
    const order = outlines[0]?.order;
    if (
        order?.courses.length !== outlines.length ||
        outlines.some(({ ref }, i) => order.courses[i] !== `${ref.type}/${ref.id}`)
    )
        return sections;

    const remaining = new Map<string, SectionView>();
    const items = new Map<string, { item: ItemView; section: SectionView }>();
    for (const section of sections) {
        remaining.set(section.id, section);
        for (const item of section.items) items.set(item.id, { item, section });
        section.items = [];
    }

    const result: SectionView[] = [];
    for (const entry of order.sections) {
        const section = remaining.get(entry.id);
        if (!section) continue;
        remaining.delete(entry.id);
        for (const id of entry.items) {
            const found = items.get(id);
            if (!found) continue;
            section.items.push(found.item);
            items.delete(id);
        }
        result.push(section);
    }

    // Keep new items and sections, including those added while another editor reordered.
    for (const { item, section } of items.values()) section.items.push(item);
    return [...result, ...remaining.values()];
}
