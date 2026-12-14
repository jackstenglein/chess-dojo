import {
    invalidCourseAboutField,
    isCourseSourceUrl,
    COURSE_ABOUT_LIMITS as limit,
    type CourseAbout,
    type CourseAboutField,
    type CourseAboutKey,
    type CourseKind,
    type CourseReference,
} from '@jackstenglein/chess-dojo-common/src/database/course';
import { ArrowDownward, ArrowUpward, ChevronRight, DeleteOutlined } from '@mui/icons-material';
import {
    Box,
    Button,
    Checkbox,
    FormControlLabel,
    IconButton,
    Stack,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import type { Attribution } from '../CourseByline';
import type { EditOp } from '../courseEditor';
import { CommitField, type FieldDraft } from './CommitField';
import { ManageCard } from './ManageCard';

export type AboutDraftKey =
    | keyof Attribution
    | CourseAboutKey
    | `${CourseAboutKey}.title`
    | `reference.${number}.${'label' | 'url'}`;
type DraftFor = (field: AboutDraftKey) => FieldDraft;

function courseAboutAnswer(field: CourseAboutField): string {
    switch (field.key) {
        case 'introduction':
        case 'whenToCheck':
            return field.text ?? '';
        case 'steps':
            return (field.steps ?? []).join('\n');
        case 'outcomes':
            return (field.outcomes ?? []).join('\n');
        case 'references':
            return (field.references ?? []).map((r) => r.label).join(' · ');
    }
}

function editText(
    field: Exclude<CourseAboutField, { key: 'references' }>,
    text: string,
): CourseAboutField {
    const lines = () =>
        text
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean);
    switch (field.key) {
        case 'steps':
            return { ...field, steps: lines() };
        case 'outcomes':
            return { ...field, outcomes: lines() };
        default:
            return { ...field, text: text.trim() };
    }
}

function ReferenceInputs({
    field,
    draftFor,
    apply,
    example,
}: {
    example: string;
    field: Extract<CourseAboutField, { key: 'references' }>;
    draftFor: DraftFor;
    apply: (field: CourseAboutField) => boolean;
}) {
    const t = useTranslations('study.courseSettings.about');
    const rows = field.references ?? [];
    const remove = (index: number) => {
        if (!apply({ ...field, references: rows.filter((_, i) => i !== index) })) return;
        for (let i = index; i < limit.references; i++)
            for (const key of ['label', 'url'] as const)
                draftFor(`reference.${i}.${key}`).change(
                    draftFor(`reference.${i + 1}.${key}`).text,
                );
    };
    return (
        <Stack spacing={1.5}>
            {Array.from({ length: Math.min(limit.references, rows.length + 1) }, (_, index) => {
                const row = rows[index];
                const label = draftFor(`reference.${index}.label`),
                    url = draftFor(`reference.${index}.url`);
                const ref = (key: 'label' | 'url', v: string): CourseReference => ({
                    label: (key === 'label' ? v : (label.text ?? row?.label ?? '')).trim(),
                    url: (key === 'url' ? v : (url.text ?? row?.url ?? '')).trim() || undefined,
                });
                const changed = (key: 'label' | 'url', v: string) => {
                    const item = ref(key, v);
                    if (!item.label && !item.url) {
                        remove(index);
                        return true;
                    }
                    const next = [...rows];
                    next[index] = item;
                    if (!apply({ ...field, references: next })) return false;
                    label.change(undefined);
                    url.change(undefined);
                    return true;
                };
                return (
                    <Stack
                        key={index}
                        direction={{ xs: 'column', sm: 'row' }}
                        sx={{ gap: 1, alignItems: { sm: 'start' } }}
                    >
                        <CommitField
                            label={t('referenceLabel', { n: index + 1 })}
                            placeholder={example}
                            value={row?.label ?? ''}
                            fieldDraft={label}
                            size='small'
                            fullWidth
                            onCommit={(v) => changed('label', v)}
                            error={
                                label.text !== undefined &&
                                (!label.text.trim() || Array.from(label.text).length > limit.label)
                            }
                            slotProps={{ inputLabel: { shrink: true } }}
                        />
                        <CommitField
                            label={t('referenceUrl', { n: index + 1 })}
                            placeholder='https://…'
                            value={row?.url ?? ''}
                            fieldDraft={url}
                            size='small'
                            fullWidth
                            onCommit={(v) => changed('url', v)}
                            error={
                                url.text !== undefined &&
                                !!url.text.trim() &&
                                (!isCourseSourceUrl(url.text.trim()) ||
                                    Array.from(url.text.trim()).length > limit.url ||
                                    !ref('url', url.text).label)
                            }
                            slotProps={{ inputLabel: { shrink: true } }}
                        />
                        {row && (
                            <IconButton
                                size='small'
                                aria-label={t('removeReference', { n: index + 1 })}
                                onClick={() => remove(index)}
                            >
                                <DeleteOutlined fontSize='small' />
                            </IconButton>
                        )}
                    </Stack>
                );
            })}
        </Stack>
    );
}

/** Include drafts in the preview without saving unfinished answers. */
export function previewAbout(fields: CourseAbout, draftFor: DraftFor): CourseAbout {
    return fields.map((field) => {
        const title = draftFor(`${field.key}.title`).text ?? field.title;
        if (field.key === 'references') {
            const references = Array.from({ length: limit.references }, (_, index) => {
                const row = field.references?.[index];
                return {
                    label: draftFor(`reference.${index}.label`).text ?? row?.label ?? '',
                    url: draftFor(`reference.${index}.url`).text ?? row?.url,
                };
            }).filter((row) => row.label.trim());
            return { ...field, title, references };
        }
        const text = draftFor(field.key).text;
        return { ...(text === undefined ? field : editText(field, text)), title };
    });
}

interface AboutProps {
    fields: CourseAbout;
    kind?: CourseKind;
    draftFor: DraftFor;
    save: (op: Extract<EditOp, { type: 'setCourseAboutField' | 'setCourseAboutOrder' }>) => boolean;
}

export function AboutField({
    fields,
    kind,
    draftFor,
    save,
    index,
}: AboutProps & { index: number }) {
    const t = useTranslations('study.courseSettings.about');
    const id = useId();
    const field = fields[index];
    const replace = (f: CourseAboutField) =>
        fields.map((previous) => (previous.key === f.key ? f : previous));
    const apply = (f: CourseAboutField) => {
        const next = replace(f);
        return !invalidCourseAboutField(next) && save({ type: 'setCourseAboutField', field: f });
    };
    const move = (offset: number) => {
        const next = fields.map((field) => field.key);
        const to = index + offset;
        [next[index], next[to]] = [next[to], next[index]];
        save({ type: 'setCourseAboutOrder', keys: next });
    };
    const category = kind ?? 'none';
    const example = kind ?? 'general';
    const key = field.key;
    const question = key === 'introduction' ? t('titles.introduction') : t(`questions.${key}`);
    const title = field.title || t(`titles.${key}`);
    const control = `${id}-${key}`;
    const draft = draftFor(key),
        titleDraft = draftFor(`${key}.title`);
    const [restoreDisplay] = useState(titleDraft.text !== undefined);
    const helper =
        key === 'steps' || key === 'whenToCheck'
            ? t(`helpers.${key}`) + ' ' + t(`kinds.${category}.${key}`)
            : t(`helpers.${key}`);
    return (
        <Box key={key} component='section' aria-labelledby={control + '-label'}>
            <Typography
                id={control + '-label'}
                component={key === 'references' ? 'h3' : 'label'}
                htmlFor={control}
                variant='subtitle2'
                sx={{ display: 'block', mb: 0.25, fontWeight: 650 }}
            >
                {question}
            </Typography>
            <Typography
                component='p'
                variant='body2'
                color='text.secondary'
                id={control + '-hint'}
                sx={{ mb: 1, display: key === 'introduction' ? 'none' : undefined }}
            >
                {helper}
            </Typography>
            {field.key === 'references' ? (
                <>
                    <ReferenceInputs
                        field={field}
                        draftFor={draftFor}
                        apply={apply}
                        example={t(`examples.${example}.references`)}
                    />
                    <Typography variant='caption' color='text.secondary'>
                        {t('limits.references')}
                    </Typography>
                </>
            ) : (
                <CommitField
                    id={control}
                    value={courseAboutAnswer(field)}
                    fieldDraft={draft}
                    placeholder={t(`examples.${example}.${field.key}`)}
                    fullWidth
                    size='small'
                    multiline
                    minRows={field.key === 'introduction' ? 4 : field.key === 'whenToCheck' ? 2 : 3}
                    onCommit={(v) => apply(editText(field, v))}
                    error={
                        draft.text !== undefined &&
                        !!invalidCourseAboutField(replace(editText(field, draft.text)))
                    }
                    helperText={t(`limits.${key}`)}
                    slotProps={{
                        htmlInput: {
                            'aria-describedby': control + '-hint ' + control + '-helper-text',
                        },
                    }}
                />
            )}

            <Box
                component='details'
                open={restoreDisplay}
                sx={{
                    mt: 0.75,
                    '& > summary': {
                        cursor: 'pointer',
                        color: 'text.secondary',
                        fontSize: '.8rem',
                        py: 0.5,
                    },
                }}
            >
                <Box component='summary' aria-label={t('displayFor', { name: question })}>
                    {field.hidden ? t('hidden') : field.title || t('display')}
                </Box>
                <Stack spacing={0.75} sx={{ mt: 1 }}>
                    <CommitField
                        label={t('visibleTitle')}
                        placeholder={t(`titles.${key}`)}
                        value={field.title ?? ''}
                        fieldDraft={titleDraft}
                        onCommit={(value) =>
                            apply({
                                ...field,
                                title: value.trim() || undefined,
                            })
                        }
                        error={Array.from(titleDraft.text ?? '').length > limit.title}
                        helperText={t('titleHint')}
                        size='small'
                        slotProps={{ inputLabel: { shrink: true } }}
                    />
                    <Stack
                        direction='row'
                        sx={{
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                        }}
                    >
                        <FormControlLabel
                            control={
                                <Checkbox
                                    size='small'
                                    checked={!!field.hidden}
                                    onChange={(_, checked) =>
                                        apply({
                                            ...field,
                                            hidden: checked || undefined,
                                        })
                                    }
                                />
                            }
                            label={t('hide')}
                        />
                        {key !== 'introduction' && (
                            <Stack direction='row'>
                                <IconButton
                                    aria-label={t('up', { name: title })}
                                    disabled={index <= 1}
                                    onClick={() => move(-1)}
                                >
                                    <ArrowUpward fontSize='small' />
                                </IconButton>
                                <IconButton
                                    aria-label={t('down', { name: title })}
                                    disabled={index === fields.length - 1}
                                    onClick={() => move(1)}
                                >
                                    <ArrowDownward fontSize='small' />
                                </IconButton>
                            </Stack>
                        )}
                    </Stack>
                </Stack>
            </Box>
        </Box>
    );
}

export function CourseAboutCard(props: AboutProps) {
    const { fields, draftFor } = props;
    const t = useTranslations('study.courseSettings.about');
    const id = useId();
    const hasReferenceDraft = () =>
        Array.from({ length: limit.references }, (_, i) => i).some(
            (i) =>
                draftFor(`reference.${i}.label`).text !== undefined ||
                draftFor(`reference.${i}.url`).text !== undefined,
        );
    const hasDraft = (field: CourseAboutField) =>
        draftFor(field.key).text !== undefined ||
        draftFor(`${field.key}.title`).text !== undefined ||
        (field.key === 'references' && hasReferenceDraft());

    const additional = fields.slice(1);
    const [expanded, setExpanded] = useState(false);
    const open = expanded || additional.some(hasDraft);
    return (
        <ManageCard title={t('title')} subtitle={t('subtitle')} data-testid='manager-course-about'>
            <Button
                aria-expanded={open}
                aria-controls={id}
                onClick={() => setExpanded(!open)}
                startIcon={<ChevronRight sx={{ transform: open ? 'rotate(90deg)' : undefined }} />}
                sx={{ textTransform: 'none', ml: -1 }}
            >
                {t('additional')}
            </Button>
            {open && (
                <Stack id={id} spacing={2.75} sx={{ mt: 2 }}>
                    {additional.map((field, index) => (
                        <AboutField key={field.key} {...props} index={index + 1} />
                    ))}
                </Stack>
            )}
        </ManageCard>
    );
}
