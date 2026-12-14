import { Alert, AlertTitle, Button, Stack, Typography } from '@mui/material';
import { useFormatter, useTranslations } from 'next-intl';
import { ReactNode, useState } from 'react';
import {
    CourseEditor,
    CourseOutline,
    EditError,
    EditorState,
    ItemId,
    RebaseReport,
    SaveState,
    SectionId,
    TooLarge,
} from '../courseEditor';

type Translate = ReturnType<typeof useTranslations<'study.manage'>>;

export function saveLabel(t: Translate, save: SaveState): { text: string; warn: boolean } {
    switch (save.status) {
        case 'saved':
            return { text: t('save.saved'), warn: false };
        case 'unsaved':
            return { text: t('save.unsaved'), warn: false };
        case 'saving':
            return { text: t('save.saving'), warn: false };
        case 'failed':
            return { text: t(save.retrying ? 'save.failed' : 'save.blocked'), warn: true };
        case 'blocked':
            return { text: t('save.blocked'), warn: true };
        case 'conflict':
            return { text: t('save.conflict'), warn: true };
    }
}

/** Use decimal kilobytes to match the 400 KB limit. */
export function kilobytes(t: Translate, bytes: number): string {
    return t('kilobytes', { value: Math.ceil(bytes / 1000) });
}

function shortTitle(title: string) {
    return title.length > 65 ? title.slice(0, 64).trimEnd() + '…' : title;
}

export function tooLargeText(t: Translate, error: TooLarge): string {
    return t('tooLarge', {
        size: kilobytes(t, error.bytes),
        limit: kilobytes(t, error.limit),
        largest: error.largest
            .map((entry) =>
                t('largestItem', {
                    title: shortTitle(entry.title),
                    size: kilobytes(t, entry.bytes),
                }),
            )
            .join(', '),
    });
}

export function editErrorText(t: Translate, error: EditError, outline: CourseOutline): string {
    switch (error.kind) {
        case 'missingItem':
        case 'unidentifiedItem':
        case 'missingSection':
            return t('errors.missing');
        case 'sectionLocked':
            return t('errors.sectionLocked', {
                name: outline.sections.find((s) => s.id === error.section)?.name ?? '',
            });
        case 'tooLarge':
            return tooLargeText(t, error);
        case 'invalid':
            return t(`errors.${error.reason ?? 'invalid'}`);
    }
}

export function invalidSaveText(t: Translate, message: string) {
    const courseLimit = /^Invalid request: you can have at most (\d+) courses of your own$/.exec(
        message,
    );
    if (courseLimit) return t('blocked.courseLimit', { limit: Number(courseLimit[1]) });
    const nameLimit = /(?:name of|name must have) 1 to (\d+) characters/.exec(message);
    const sectionLimit = /section name can have at most (\d+) characters/i.exec(message);
    const corrections = [];
    if (nameLimit) corrections.push(t('blocked.nameLength', { limit: Number(nameLimit[1]) }));
    if (sectionLimit)
        corrections.push(t('blocked.sectionNameLength', { limit: Number(sectionLimit[1]) }));
    if (corrections.length) return corrections.join(' ');
    if (
        message === 'The course needs a name.' ||
        message === 'Invalid request: course name cannot be empty'
    )
        return t('blocked.nameNeeded');
    return t('blocked.invalidBody');
}

// The outline may no longer include a deleted chapter or section when the conflict appears.
function outlineNames(
    outline: CourseOutline,
    previous?: { items: Map<ItemId, string>; sections: Map<SectionId, string> },
) {
    const items = new Map(previous?.items);
    const sections = new Map(previous?.sections);
    for (const section of outline.sections) {
        sections.set(section.id, shortTitle(section.name));
        for (const item of section.items) items.set(item.id, shortTitle(item.title));
    }
    return { outline, items, sections };
}

function skippedText(t: Translate, report: RebaseReport, names: ReturnType<typeof outlineNames>) {
    const missing = new Set<ItemId>();
    const unidentified = new Set<ItemId>();
    const changed = new Map<ItemId, string>();
    const messages = new Set<string>();
    for (const { error } of report.skipped) {
        switch (error.kind) {
            case 'missingItem':
                missing.add(error.item);
                break;
            case 'unidentifiedItem':
                unidentified.add(error.item);
                break;
            case 'itemChanged':
                changed.set(error.item, shortTitle(error.title) || t('untitledChapter'));
                break;
            case 'sectionChanged':
            case 'missingSection':
                messages.add(
                    t(
                        error.kind === 'sectionChanged'
                            ? 'report.sectionChanged'
                            : 'report.missingSection',
                        {
                            name: names.sections.get(error.section) || t('contents.unnamedSection'),
                        },
                    ),
                );
                break;
            default:
                messages.add(editErrorText(t, error, names.outline));
        }
    }
    const titles = (items: Set<ItemId>) =>
        [...items].map((id) => names.items.get(id) || t('untitledChapter')).join(', ');
    if (missing.size)
        messages.add(t('report.missingItems', { count: missing.size, titles: titles(missing) }));
    if (unidentified.size)
        messages.add(t('report.unidentifiedItems', { titles: titles(unidentified) }));
    if (changed.size)
        messages.add(
            t('report.changedItems', {
                count: changed.size,
                titles: [...changed.values()].join(', '),
            }),
        );
    return [...messages].join(' ');
}

function fieldConflictText(
    t: Translate,
    about: ReturnType<typeof useTranslations<'study.courseSettings.about'>>,
    section: ReturnType<typeof useTranslations<'study.edit.section'>>,
    list: ReturnType<typeof useFormatter>['list'],
    report: RebaseReport,
    names: ReturnType<typeof outlineNames>,
    phase: 'conflict' | 'report',
) {
    const targets = new Map<string, { name: string; fields: Set<string> }>();
    function add(key: string, name: string, label: string) {
        const target = targets.get(key);
        if (target) target.fields.add(label);
        else targets.set(key, { name, fields: new Set([label]) });
    }
    for (const { item, field, title } of report.overwrittenFields ?? []) {
        const name =
            (phase === 'report' && names.items.get(item)) ||
            shortTitle(title) ||
            t('untitledChapter');
        add(`item:${item}`, name, t(`report.fields.${field}`));
    }
    for (const key of report.overwrittenAbout ?? []) {
        add(
            'about',
            about('title'),
            key === 'order' ? t('report.fields.aboutOrder') : about(`titles.${key}`),
        );
    }
    const milestoneFields = {
        mode: 'milestoneMode',
        description: 'milestoneDescription',
        tasks: 'milestoneTasks',
        sectionDefaultMode: 'mode',
        sectionOfferedModes: 'mode',
        courseOrder: 'placement',
    } as const;
    for (const { target, field, title } of report.overwrittenMilestones ?? []) {
        const label =
            field === 'sectionDescription'
                ? section('conflictDescription')
                : t(`report.fields.${milestoneFields[field]}`);
        const name = shortTitle(title);
        switch (target.kind) {
            case 'course':
                add(
                    'course',
                    (phase === 'report' && shortTitle(names.outline.settings.name)) ||
                        name ||
                        t('untitled'),
                    label,
                );
                break;
            case 'section':
                add(
                    `section:${target.section}`,
                    (phase === 'report' && names.sections.get(target.section)) ||
                        name ||
                        t('contents.unnamedSection'),
                    label,
                );
                break;
            case 'item':
                add(
                    `item:${target.item}`,
                    (phase === 'report' && names.items.get(target.item)) ||
                        name ||
                        t('untitledChapter'),
                    label,
                );
                break;
        }
    }
    const groups = new Map<string, string[]>();
    for (const target of targets.values()) {
        const labels = list(target.fields);
        const titles = groups.get(labels);
        if (titles) titles.push(target.name);
        else groups.set(labels, [target.name]);
    }
    return [...groups]
        .map(([fields, titles]) => t(`${phase}.fieldOverwrite`, { fields, titles: list(titles) }))
        .join(' ');
}

interface Notice {
    key: string;
    title: string;
    body: ReactNode;
    actions?: ReactNode;
}

export function Actions({ children }: { children: ReactNode }) {
    return (
        <Stack direction='row' sx={{ gap: 1, mt: 1.5 }}>
            {children}
        </Stack>
    );
}

export function CourseNotice({
    editor,
    state,
    refusal,
    onDismissRefusal,
    onDiscard,
}: {
    editor: CourseEditor;
    state: EditorState;
    /** Keep the most recent error visible until the member dismisses it. */
    refusal?: EditError;
    onDismissRefusal: () => void;
    /** Leave the page and discard changes the server rejected. */
    onDiscard?: () => void;
}) {
    const t = useTranslations('study.manage');
    const tDraft = useTranslations('study.edit.draft');
    const about = useTranslations('study.courseSettings.about');
    const section = useTranslations('study.edit.section');
    const { list } = useFormatter();
    const { save, report, outline } = state;
    const [names, setNames] = useState(() => outlineNames(outline));
    if (names.outline !== outline) {
        const sameCourse =
            names.outline.ref.type === outline.ref.type && names.outline.ref.id === outline.ref.id;
        const rememberRemoved =
            sameCourse && (save.status !== 'saved' || report.skipped.length > 0);
        setNames(outlineNames(outline, rememberRemoved ? names : undefined));
    }
    const titleOf = (item: ItemId) => names.items.get(item) || t('untitledChapter');
    const titles = (items: ItemId[]) => items.map(titleOf).join(', ');
    const notices: Notice[] = [];

    if (save.status === 'conflict') {
        const { skipped, overwritten } = save.report;
        notices.push({
            key: 'conflict',
            title: t('conflict.title'),
            body: [
                skipped.length > 0 && skippedText(t, save.report, names),
                overwritten.length > 0 &&
                    t('conflict.overwritten', { titles: titles(overwritten) }),
                fieldConflictText(t, about, section, list, save.report, names, 'conflict'),
                save.uncertain && t('conflict.uncertain'),
                t('conflict.choices'),
            ]
                .filter(Boolean)
                .join(' '),
            actions: (
                <Actions>
                    <Button
                        variant='outlined'
                        color='warning'
                        size='small'
                        onClick={() => void editor.resolveConflict('keepMine')}
                    >
                        {t('conflict.keepMine')}
                    </Button>
                    <Button
                        color='warning'
                        size='small'
                        onClick={() => void editor.resolveConflict('takeTheirs')}
                    >
                        {t('conflict.takeTheirs')}
                    </Button>
                </Actions>
            ),
        });
    } else if (save.status === 'failed') {
        notices.push({
            key: 'failed',
            title: t('failed.title'),
            body: save.retrying ? t('failed.body') : tDraft('failedBody'),
            // Without automatic retries, the view's own Save button tries again.
            actions: save.retrying && (
                <Actions>
                    <Button
                        variant='outlined'
                        color='warning'
                        size='small'
                        onClick={() => void editor.flush()}
                    >
                        {t('failed.retry')}
                    </Button>
                </Actions>
            ),
        });
    } else if (save.status === 'blocked') {
        const reason = save.reason;
        const discard = onDiscard && (
            <Actions>
                <Button
                    variant='outlined'
                    color='warning'
                    size='small'
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={onDiscard}
                >
                    {t('blocked.discard')}
                </Button>
            </Actions>
        );
        switch (reason.kind) {
            case 'creditsNotSaved':
                notices.push({
                    key: 'creditsNotSaved',
                    title: t('blocked.creditsTitle'),
                    body: t('blocked.creditsBody'),
                    actions: discard,
                });
                break;
            case 'tooLarge':
                notices.push({
                    key: 'tooLarge',
                    title: t('blocked.tooLargeTitle'),
                    body: `${tooLargeText(t, reason)} ${t('blocked.notSaved')}`,
                    actions: discard,
                });
                break;
            case 'invalid':
                notices.push({
                    key: 'invalid',
                    title: t('blocked.invalidTitle'),
                    body: `${invalidSaveText(t, reason.message)} ${t('blocked.notSaved')}`,
                    actions: discard,
                });
                break;
            case 'forbidden':
                notices.push({
                    key: 'forbidden',
                    title: t('blocked.forbiddenTitle'),
                    body: t('blocked.forbiddenBody'),
                    actions: discard,
                });
                break;
            case 'notFound':
                notices.push({
                    key: 'notFound',
                    title: t('blocked.notFoundTitle'),
                    body: t('blocked.notFoundBody'),
                    actions: discard,
                });
                break;
            case 'unreadableItem':
                notices.push({
                    key: 'unreadable',
                    title: t('blocked.unreadableTitle', { title: titleOf(reason.item) }),
                    body: t('blocked.unreadableBody'),
                    actions: (
                        <Actions>
                            <Button
                                variant='outlined'
                                color='warning'
                                size='small'
                                onClick={() => editor.discardBoardEdits(reason.item)}
                            >
                                {t('blocked.discardBoard')}
                            </Button>
                        </Actions>
                    ),
                });
                break;
        }
    }

    if (
        report.skipped.length ||
        report.overwritten.length ||
        report.overwrittenFields?.length ||
        report.overwrittenAbout?.length ||
        report.overwrittenMilestones?.length
    ) {
        notices.push({
            key: 'report',
            title:
                report.skipped.length > 0 ? t('report.skippedTitle') : t('report.overwrittenTitle'),
            body: [
                report.skipped.length > 0 && skippedText(t, report, names),
                report.overwritten.length > 0 &&
                    t('report.overwritten', { titles: titles(report.overwritten) }),
                fieldConflictText(t, about, section, list, report, names, 'report'),
            ]
                .filter(Boolean)
                .join(' '),
            actions: (
                <Actions>
                    <Button
                        variant='outlined'
                        color='warning'
                        size='small'
                        onClick={() => editor.dismissReport()}
                    >
                        {t('report.dismiss')}
                    </Button>
                </Actions>
            ),
        });
    }

    if (refusal) {
        notices.push({
            key: 'refusal',
            title: t('errors.title'),
            body: editErrorText(t, refusal, outline),
            actions: (
                <Actions>
                    <Button
                        variant='outlined'
                        color='warning'
                        size='small'
                        onClick={onDismissRefusal}
                    >
                        {t('report.dismiss')}
                    </Button>
                </Actions>
            ),
        });
    }

    if (notices.length === 0) return null;
    return (
        <Stack sx={{ gap: 1.5 }} data-testid='course-notice'>
            {notices.map(({ key, ...notice }) => (
                <NoticeAlert key={key} {...notice} />
            ))}
        </Stack>
    );
}

export function NoticeAlert({ title, body, actions }: Omit<Notice, 'key'>) {
    return (
        <Alert severity='warning' variant='outlined' sx={{ overflowWrap: 'anywhere' }}>
            <AlertTitle>{title}</AlertTitle>
            <Typography variant='body2'>{body}</Typography>
            {actions}
        </Alert>
    );
}
