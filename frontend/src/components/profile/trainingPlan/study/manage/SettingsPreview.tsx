import {
    FileDownloadOffOutlined,
    FileDownloadOutlined,
    GroupsOutlined,
    LockOutlined,
} from '@mui/icons-material';
import { Box, Button, Chip, Divider, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { DEFAULT_OFFERED_MODES } from '../courseEditor';
import type { SettingsCardProps } from './SettingsCard';

type Props = Pick<SettingsCardProps, 'outline' | 'draftFor'>;

export function SettingsPreview({ outline, draftFor }: Props) {
    const t = useTranslations('study.manage');
    const {
        defaultMode,
        offeredModes = DEFAULT_OFFERED_MODES,
        audience,
        allowExport,
    } = outline.settings;
    const Audience = audience === 'editors' ? LockOutlined : GroupsOutlined;
    const Export = allowExport ? FileDownloadOutlined : FileDownloadOffOutlined;

    return (
        <Stack sx={{ gap: 2, overflowWrap: 'anywhere' }}>
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
                    gap: 2,
                }}
            >
                <Stack sx={{ gap: 1 }}>
                    <Typography component='h3' variant='subtitle2'>
                        {t('settings.defaultMode')} ·{' '}
                        {defaultMode ? t(`modes.${defaultMode}`) : t('settings.automatic')}
                    </Typography>
                    {offeredModes.length ? (
                        <>
                            <Typography variant='body2' color='text.secondary'>
                                {t('settings.offeredModes')}
                            </Typography>
                            <Stack direction='row' sx={{ gap: 0.75, flexWrap: 'wrap' }}>
                                {offeredModes.map((mode) => (
                                    <Chip key={mode} label={t(`modes.${mode}`)} size='small' />
                                ))}
                            </Stack>
                        </>
                    ) : (
                        <Typography variant='body2' color='text.secondary'>
                            {t('settings.offeredModesHelp.own')}
                        </Typography>
                    )}
                </Stack>
                <Stack sx={{ gap: 1 }}>
                    <Stack direction='row' sx={{ gap: 1, alignItems: 'center' }}>
                        <Audience fontSize='small' color='primary' />
                        <Typography component='h3' variant='subtitle2'>
                            {t(`audiences.${outline.family}.${audience}`)}
                        </Typography>
                    </Stack>
                    <Stack direction='row' sx={{ gap: 1, color: 'text.secondary' }}>
                        <Export fontSize='small' />
                        <Typography variant='body2'>
                            {t(allowExport ? 'settings.exportEnabled' : 'settings.exportDisabled')}
                        </Typography>
                    </Stack>
                </Stack>
            </Box>
            <Divider />
            <Milestones outline={outline} draftFor={draftFor} />
        </Stack>
    );
}

function Milestones({ outline, draftFor }: Props) {
    const t = useTranslations('study');
    const [expanded, setExpanded] = useState(false);
    const unit = outline.settings.milestoneMode ?? 'off';
    const entries =
        unit === 'chapter'
            ? outline.sections.flatMap((section) => section.items)
            : outline.sections.filter((section) => unit === 'section' && section.items.length);
    const steps = entries.map((entry, index) => {
        const section = 'items' in entry;
        const target = section ? { section: entry.id } : { item: entry.id };
        const description = draftFor(target, 'description').text;
        const tasks = draftFor(target, 'tasks').text;
        return {
            id: entry.id,
            number: index + 1,
            title: section
                ? entry.name || t('manage.contents.unnamedSection')
                : entry.title || t('manage.untitledChapter'),
            description: description ?? entry.milestone?.description,
            tasks: tasks ?? entry.milestone?.tasks,
            editing: description !== undefined || tasks !== undefined,
        };
    });
    const editing = steps.find((step) => step.editing);
    const visible = editing ? [editing] : expanded ? steps : steps.slice(0, 3);

    return (
        <Stack sx={{ gap: 1.5 }}>
            <Typography component='h3' variant='subtitle2'>
                {t('manage.milestones.setting', { mode: t(`manage.milestones.${unit}`) })}
            </Typography>
            {unit !== 'off' && !steps.length && (
                <Typography variant='body2' color='text.secondary'>
                    {t('coursePage.empty')}
                </Typography>
            )}
            {visible.map((step) => (
                <Stack key={step.id} direction='row' sx={{ gap: 1.25 }}>
                    <Box
                        sx={{
                            display: 'grid',
                            placeItems: 'center',
                            flexShrink: 0,
                            alignSelf: 'start',
                            minWidth: 25,
                            height: 25,
                            borderRadius: '50%',
                            bgcolor: 'action.selected',
                            color: 'primary.main',
                            typography: 'caption',
                        }}
                    >
                        {step.number}
                    </Box>
                    <Stack sx={{ gap: 0.5, whiteSpace: 'pre-line', maxWidth: '70ch' }}>
                        <Typography variant='subtitle2'>{step.title}</Typography>
                        {step.description && (
                            <Typography variant='body2' color='text.secondary'>
                                {step.description}
                            </Typography>
                        )}
                        {step.tasks && <Typography variant='body2'>{step.tasks}</Typography>}
                    </Stack>
                </Stack>
            ))}
            {!editing && steps.length > 3 && (
                <Button
                    size='small'
                    onClick={() => setExpanded(!expanded)}
                    sx={{ alignSelf: 'start' }}
                >
                    {t(expanded ? 'courseContents.less' : 'courseContents.more')}
                </Button>
            )}
        </Stack>
    );
}
