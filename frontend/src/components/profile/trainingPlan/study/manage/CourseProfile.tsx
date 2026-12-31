import type { RequirementCategory } from '@/database/requirement';
import {
    COURSE_ABOUT_LIMITS,
    defaultCourseAbout,
    isCourseSourceUrl,
    normalizeCourseAbout,
} from '@jackstenglein/chess-dojo-common/src/database/course';
import { MenuBookOutlined } from '@mui/icons-material';
import { Box, Button, Divider, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { CategoryLabel } from '../../CategoryLabel';
import { TaskDescription } from '../../TaskDescription';
import { courseAboutFields, CourseTeachingNotes } from '../CourseAbout';
import { contentsDetails, CourseByline, type Attribution } from '../CourseByline';
import { CourseCover } from '../CourseCover';
import { COURSE_KINDS, CourseEditor, CourseKind, CourseOutline, EditOp } from '../courseEditor';
import { CommitField, FieldDraft } from './CommitField';
import { ContentPreview } from './ContentPreview';
import { AboutDraftKey, AboutField, CourseAboutCard, previewAbout } from './CourseAboutCard';
import { CourseCoverField } from './CourseCoverField';
import { FieldSelect } from './ItemSelects';
import { LivePreview, type PreviewControls } from './LivePreview';
import { ManageCard } from './ManageCard';

export interface Assignment {
    title: string;
    category?: RequirementCategory;
    cohort: string;
    description?: string;
}

interface CourseProfileProps extends PreviewControls {
    page: 'profile' | 'contents';
    assignment?: Assignment;
    pendingCover?: string | null;
    setPendingCover: (value?: string | null) => void;
    onContents?: () => void;
    outline: CourseOutline;
    apply: CourseEditor['apply'];
    commitField: (op: EditOp) => boolean;
    draftFor: (field: 'name' | AboutDraftKey) => FieldDraft;
    /** Editors of another member's course cannot change the cover or About fields. */
    setCover?: CourseEditor['setCover'];
}

export function CourseProfile({
    page,
    assignment,
    pendingCover,
    setPendingCover,
    onContents,
    outline,
    apply,
    commitField,
    draftFor,
    setCover,
    ...controls
}: CourseProfileProps) {
    const t = useTranslations('study');
    const { settings, coverUrl } = outline;
    const name = draftFor('name');
    const title = (name.text ?? settings.name).trim() || t('manage.untitled');
    const contents = page === 'contents';
    const { kind } = settings;
    const fields = normalizeCourseAbout(settings.about) ?? defaultCourseAbout();
    const about = { fields, kind, draftFor, save: commitField };
    const displayed = previewAbout(fields, draftFor);
    const notes = courseAboutFields(displayed).filter((f) => f.key !== 'introduction');
    const { description, credit, inherited } = contentsDetails(
        title,
        displayed,
        assignment ? undefined : outline.description,
        assignment?.description,
    );
    const label = [
        kind && t(`manage.kinds.${kind}`),
        contents && assignment?.cohort && t('coursePage.cohort', { cohort: assignment.cohort }),
    ]
        .filter(Boolean)
        .join(' · ');
    const byline: Attribution = {
        author: draftFor('author').text ?? credit.author,
        sourceLabel: draftFor('sourceLabel').text ?? credit.sourceLabel,
        sourceUrl: draftFor('sourceUrl').text ?? credit.sourceUrl,
    };

    const preview = (
        <Stack sx={{ gap: 2 }}>
            <Stack direction='row' sx={{ alignItems: 'flex-start', gap: 2 }}>
                <CourseCover
                    src={pendingCover === undefined ? coverUrl : (pendingCover ?? undefined)}
                    kind={kind}
                    size={{ xs: 60, md: contents ? 72 : 98 }}
                />
                <Box sx={{ minWidth: 0 }}>
                    {!contents && assignment?.category ? (
                        <CategoryLabel category={assignment.category} />
                    ) : (
                        label && (
                            <Typography
                                variant='overline'
                                color='text.secondary'
                                sx={{ lineHeight: 1.55 }}
                            >
                                {label}
                            </Typography>
                        )
                    )}
                    <Typography
                        component='h3'
                        variant='h5'
                        sx={{ fontWeight: 700, lineHeight: 1.2, letterSpacing: '-.02em' }}
                    >
                        {contents ? title : assignment?.title || title}
                    </Typography>
                    {contents && <CourseByline {...byline} />}
                    {contents && description && (
                        <Box
                            sx={{ mt: 1, color: 'text.secondary', '& p': { typography: 'body2' } }}
                        >
                            <TaskDescription nestedHeadings>{description}</TaskDescription>
                        </Box>
                    )}
                </Box>
            </Stack>
            {contents ? (
                <>
                    {notes.length > 0 && <CourseTeachingNotes fields={notes} />}
                    <Divider />
                    <ContentPreview outline={outline} />
                </>
            ) : (
                <>
                    <Stack
                        direction='row'
                        sx={{
                            alignItems: 'center',
                            gap: 1,
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                        }}
                    >
                        <Typography variant='body2' color='text.secondary'>
                            {t('courseContents.sections', { count: outline.sections.length })} ·{' '}
                            {t('coursePage.chapters', {
                                count: outline.sections.reduce(
                                    (n, section) => n + section.items.length,
                                    0,
                                ),
                            })}
                        </Typography>
                        {onContents && (
                            <Button
                                variant='outlined'
                                size='small'
                                startIcon={<MenuBookOutlined />}
                                onClick={onContents}
                                sx={{ textTransform: 'none' }}
                            >
                                {t('overview.contents')}
                            </Button>
                        )}
                    </Stack>
                </>
            )}
        </Stack>
    );
    const m = useTranslations('study.manage');
    const intro = fields[0];
    if (contents)
        return (
            <LivePreview {...controls} preview={preview}>
                {setCover && intro.key === 'introduction' ? (
                    <Stack sx={{ gap: 2.5 }}>
                        <ManageCard title={m('tabs.contents')} subtitle={m('contentsHint')}>
                            <Stack sx={{ gap: 2.5 }}>
                                <AboutField {...about} index={0} />
                                <Divider />
                                <Stack sx={{ gap: 2 }}>
                                    <Box>
                                        <Typography variant='subtitle2' sx={{ fontWeight: 650 }}>
                                            {m('credit')}
                                        </Typography>
                                        {inherited && (
                                            <Typography variant='body2' color='text.secondary'>
                                                {m('inheritedCredit')}
                                            </Typography>
                                        )}
                                    </Box>
                                    {(['author', 'sourceLabel', 'sourceUrl'] as const).map(
                                        (key) => {
                                            const value = byline[key]?.trim();
                                            const length = Array.from(value ?? '').length;
                                            const limit =
                                                key === 'sourceUrl'
                                                    ? COURSE_ABOUT_LIMITS.url
                                                    : COURSE_ABOUT_LIMITS.label;
                                            const invalid =
                                                key === 'sourceUrl' &&
                                                !!value &&
                                                !isCourseSourceUrl(value);
                                            return (
                                                <CommitField
                                                    key={key}
                                                    fullWidth
                                                    size='small'
                                                    label={m(key)}
                                                    value={credit[key] ?? ''}
                                                    fieldDraft={draftFor(key)}
                                                    error={invalid || length > limit}
                                                    helperText={
                                                        invalid
                                                            ? m('invalidUrl')
                                                            : length > limit
                                                              ? m('creditLimit', { limit })
                                                              : undefined
                                                    }
                                                    onCommit={(value) =>
                                                        !invalid &&
                                                        length <= limit &&
                                                        commitField({
                                                            type: 'setCourseAboutField',
                                                            field: {
                                                                ...intro,
                                                                ...credit,
                                                                [key]: value.trim() || undefined,
                                                            },
                                                        })
                                                    }
                                                />
                                            );
                                        },
                                    )}
                                </Stack>
                            </Stack>
                        </ManageCard>
                        <CourseAboutCard {...about} />
                    </Stack>
                ) : (
                    <Typography color='text.secondary'>{m('contentsReadOnly')}</Typography>
                )}
            </LivePreview>
        );
    return (
        <LivePreview {...controls} preview={preview}>
            <ManageCard
                title={m('settings.details')}
                subtitle={m(assignment ? 'assignmentHint' : 'overviewHint')}
            >
                <Stack sx={{ gap: 2.5 }}>
                    {setCover && (
                        <CourseCoverField
                            coverUrl={coverUrl}
                            kind={settings.kind}
                            setCover={setCover}
                            pending={pendingCover}
                            setPending={setPendingCover}
                        />
                    )}
                    <CommitField
                        fieldDraft={name}
                        value={settings.name}
                        label={m('settings.courseTitle')}
                        onCommit={(value) =>
                            commitField({
                                type: 'setCourseSettings',
                                settings: { name: value },
                            })
                        }
                        placeholder={m('untitled')}
                        fullWidth
                    />
                    <FieldSelect<CourseKind | 'none'>
                        label={m('settings.courseType')}
                        value={settings.kind ?? 'none'}
                        choices={['none', ...COURSE_KINDS]}
                        labelOf={(kind) => m(`kinds.${kind}`)}
                        onChange={(kind) =>
                            apply({
                                type: 'setCourseSettings',
                                settings: { kind: kind === 'none' ? undefined : kind },
                            })
                        }
                    />
                </Stack>
            </ManageCard>
        </LivePreview>
    );
}
