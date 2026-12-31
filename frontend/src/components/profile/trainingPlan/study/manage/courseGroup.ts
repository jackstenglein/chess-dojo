import {
    ApplyResult,
    CourseEditor,
    CourseOrder,
    CourseOutline,
    EditOp,
    EditorState,
    ItemId,
    ItemView,
    NewGame,
    orderedSections,
    SaveState,
    SectionId,
    SectionView,
} from '../courseEditor';

export function combinedSave(states: SaveState[]): SaveState {
    const priority = ['saved', 'saving', 'unsaved', 'blocked', 'conflict', 'failed'];
    return states.reduce((a, b) =>
        priority.indexOf(a.status) >= priority.indexOf(b.status) ? a : b,
    );
}

function local<T extends ItemId | SectionId>(id: T): T {
    return id.slice(id.indexOf(':') + 1) as T;
}

function source(id: ItemId | SectionId) {
    return Number(id.slice(0, id.indexOf(':')));
}

function scoped<T extends ItemId | SectionId>(i: number, id: T) {
    return `${i}:${id}` as T;
}

function combinedOutline(outlines: CourseOutline[]): CourseOutline {
    const first = outlines[0];
    if (outlines.length === 1) return first;
    const name =
        first.settings.name.replace(/(?:,?\s+Part\s+(?:I|1)|\s+\(1\))$/i, '').trim() ||
        first.settings.name;
    return {
        ...first,
        settings: { ...first.settings, name },
        sections: orderedSections(outlines),
    };
}

type Move = Extract<EditOp, { type: 'moveItems' | 'moveSection' }>;

/** Only the order changes. The PGN and the reader key stay with the original course. */
function reorder(editors: CourseEditor[], sections: SectionView[], op: Move): ApplyResult {
    const order: CourseOrder = {
        courses: editors.map(({ ref }) => ref.type + '/' + ref.id),
        sections: sections.map((s) => ({ id: s.id, items: s.items.map((c) => c.id) })),
    };
    if (op.type === 'moveSection') {
        const index = order.sections.findIndex((s) => s.id === op.section);
        if (index < 0) return { ok: false, error: { kind: 'missingSection', section: op.section } };
        const [moving] = order.sections.splice(index, 1);
        const before = order.sections.findIndex((s) => s.id === op.before);
        order.sections.splice(before < 0 ? order.sections.length : before, 0, moving);
    } else {
        const target = order.sections.find((s) => s.id === op.to.section);
        if (!target)
            return { ok: false, error: { kind: 'missingSection', section: op.to.section } };
        const selected = new Set<string>(op.items);
        const moving = order.sections.flatMap((s) => s.items.filter((id) => selected.has(id)));
        const locked = sections.find(
            (s) => s.locked && (s.id === target.id || s.items.some((i) => selected.has(i.id))),
        );
        if (locked) return { ok: false, error: { kind: 'sectionLocked', section: locked.id } };
        const anchor = target.items.findIndex((id) => id === op.to.before);
        const index = target.items
            .slice(0, anchor < 0 ? target.items.length : anchor)
            .filter((id) => !selected.has(id)).length;
        for (const s of order.sections) s.items = s.items.filter((id) => !selected.has(id));
        target.items.splice(index, 0, ...moving);
    }
    return editors[0].apply({ type: 'setCourseOrder', order });
}

function batch(edits: { editor: CourseEditor; op: EditOp }[]): ApplyResult {
    const grouped = new Map<CourseEditor, EditOp[]>();
    for (const { editor, op } of edits) {
        const ops = grouped.get(editor);
        if (ops) ops.push(op);
        else grouped.set(editor, [op]);
    }
    const changes: (() => void)[] = [];
    for (const [editor, [op, ...follow]] of grouped) {
        const result = editor.prepare(op, () => follow);
        if (!result.ok) return result;
        changes.push(() => result.commit());
    }
    for (const commit of changes) commit();
    return { ok: true, created: { items: [] } };
}

function applyGrouped(editors: CourseEditor[], outline: CourseOutline, op: EditOp): ApplyResult {
    const first = editors[0];
    if (editors.length === 1) return first.apply(op);
    switch (op.type) {
        case 'setCourseAboutField':
        case 'setCourseAboutOrder':
        case 'setCourseOrder':
            return first.apply(op);
        case 'setCourseSettings':
            // The first course owns the profile. Learning and access settings apply to all.
            if ('name' in op.settings || 'kind' in op.settings) return first.apply(op);
            return batch(editors.map((editor) => ({ editor, op })));
        case 'moveSection':
        case 'moveItems':
            return reorder(editors, outline.sections, op);
        case 'addSection': {
            const index = op.before ? source(op.before) : editors.length - 1;
            const result = editors[index].apply({ ...op, before: op.before && local(op.before) });
            if (result.ok && result.created.section)
                result.created.section = scoped(index, result.created.section);
            return result;
        }
        case 'deleteSection': {
            const index = source(op.section);
            const physical = editors[index]
                .getState()
                .outline.sections.find((s) => s.id === local(op.section));
            const shown = outline.sections.find((s) => s.id === op.section);
            // Never drop a PGN that the author sees under another section.
            if (
                physical &&
                shown &&
                (physical.items.length !== shown.items.length ||
                    physical.items.some((c) => !shown.items.some((i) => i.key === c.key)))
            ) {
                return {
                    ok: false,
                    error: {
                        kind: 'invalid',
                        reason: 'linkedSection',
                        message: 'The displayed chapters differ from the stored section.',
                    },
                };
            }
            return editors[index].apply({ ...op, section: local(op.section) });
        }
        case 'setSectionSettings':
        case 'setSectionMilestone':
        case 'renameSection':
            return editors[source(op.section)].apply({ ...op, section: local(op.section) });
        case 'renameItem':
        case 'setItemMilestone':
            return editors[source(op.item)].apply({ ...op, item: local(op.item) });
        case 'setItemSettings':
        case 'deleteItems':
            return batch(
                editors.flatMap((editor, index) => {
                    const items = op.items.filter((id) => source(id) === index).map(local);
                    return items.length ? [{ editor, op: { ...op, items } }] : [];
                }),
            );
        case 'addItems': {
            const index = source(op.to.section);
            const result = editors[index].apply({
                ...op,
                to: {
                    section: local(op.to.section),
                    before:
                        op.to.before && source(op.to.before) === index
                            ? local(op.to.before)
                            : undefined,
                },
            });
            if (result.ok)
                result.created.items = result.created.items.map((id) => scoped(index, id));
            return result;
        }
    }
}

function copyOf(item: ItemView): NewGame {
    return { pgn: item.pgn, title: item.title, settings: item.settings, milestone: item.milestone };
}

/** Subscribe once to all participating sessions, including their separate save and conflict notices. */
export function manageCourses(editors: CourseEditor[]) {
    const first = editors[0];
    const linked = editors.length > 1;
    const read = (states: EditorState[]) => ({
        states,
        outline: combinedOutline(states.map((s) => s.outline)),
        save: combinedSave(states.map((s) => s.save)),
        stored: states.every((s) => s.stored),
    });
    let snapshot = read(editors.map((e) => e.getState()));
    function getState() {
        const states = editors.map((e) => e.getState());
        if (states.some((s, i) => s !== snapshot.states[i])) snapshot = read(states);
        return snapshot;
    }
    const apply: CourseEditor['apply'] = (op) => applyGrouped(editors, getState().outline, op);
    const previewImport: CourseEditor['previewImport'] = (sections, ...args) => {
        const id = sections[0]?.section;
        const index = id ? source(id) : editors.length - 1;
        const result = editors[index].previewImport(
            sections.map((s) => ({ ...s, section: s.section && local(s.section) })),
            ...args,
        );
        if (!result.ok) return result;
        return {
            ...result,
            confirm: async () => {
                const saved = await result.confirm();
                return saved.ok
                    ? { ...saved, items: saved.items.map((id) => scoped(index, id)) }
                    : saved;
            },
        };
    };
    return {
        getState,
        apply,
        subscribe: (fn: () => void) => {
            const stops = editors.map((e) => e.subscribe(fn));
            return () => stops.forEach((stop) => stop());
        },
        async flush() {
            return combinedSave(await Promise.all(editors.map((e) => e.flush())));
        },
        importer: linked
            ? { listImportCourses: () => first.listImportCourses(), previewImport }
            : first,
        itemOwner: (id: ItemId) => (linked ? editors[source(id)] : first),
        copy(ids: ItemId[], name: (title: string) => string, untitled: string) {
            const selected = new Set(ids);
            const edits: { editor: CourseEditor; op: EditOp }[] = [];
            for (const section of getState().outline.sections) {
                const editor = linked ? editors[source(section.id)] : first;
                const target = linked ? local(section.id) : section.id;
                section.items.forEach((item, i) => {
                    if (!selected.has(item.id)) return;
                    const next = section.items[i + 1]?.id;
                    const before =
                        linked && next
                            ? source(next) === source(section.id)
                                ? local(next)
                                : undefined
                            : next;
                    edits.push({
                        editor,
                        op: {
                            type: 'addItems',
                            to: { section: target, before },
                            games: [{ ...copyOf(item), title: name(item.title || untitled) }],
                            untitled,
                        },
                    });
                });
            }
            return batch(edits);
        },
        copySection(section: SectionView, name: string, untitled: string): ApplyResult {
            const target = linked ? editors[source(section.id)] : first;
            const siblings = target.getState().outline.sections;
            const index = siblings.findIndex(
                (s) => s.id === (linked ? local(section.id) : section.id),
            );
            const before = siblings[index + 1]?.id;
            const result = target.prepare({ type: 'addSection', name, before }, (created) => {
                const id = created.section;
                if (!id) return [];
                const ops: EditOp[] = [];
                if (section.items.length)
                    ops.push({
                        type: 'addItems',
                        to: { section: id },
                        games: section.items.map(copyOf),
                        untitled,
                    });
                if (section.milestone)
                    ops.push({
                        type: 'setSectionMilestone',
                        section: id,
                        milestone: section.milestone,
                    });
                const { description, defaultMode, offeredModes } = section;
                if (description || defaultMode || offeredModes)
                    ops.push({
                        type: 'setSectionSettings',
                        section: id,
                        settings: { description, defaultMode, offeredModes },
                    });
                return ops;
            });
            if (!result.ok) return result;
            result.commit();
            return { ok: true, created: result.created };
        },
    };
}
