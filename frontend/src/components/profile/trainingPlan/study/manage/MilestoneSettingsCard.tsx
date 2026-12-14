import {
    Autocomplete,
    Divider,
    Stack,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import {
    CourseOutline,
    EditOp,
    ItemId,
    MILESTONE_TEXT_LIMIT,
    MilestoneMode,
    MilestoneText,
    SectionId,
} from '../courseEditor';
import { CommitField, FieldDraft } from './CommitField';
import { ManageCard } from './ManageCard';
import { SettingRow } from './SettingRow';

type Target = { item: ItemId } | { section: SectionId };
interface Choice {
    target: Target;
    label: string;
    milestone?: MilestoneText;
}

export function MilestoneSettingsCard({
    outline,
    apply,
    draftFor,
}: {
    outline: CourseOutline;
    apply: (op: EditOp) => boolean;
    draftFor: (target: Target, field: keyof MilestoneText) => FieldDraft;
}) {
    const t = useTranslations('study.manage');
    const unit = outline.settings.milestoneMode ?? 'off';
    const [picked, setPicked] = useState<ItemId | SectionId>();
    const options = useMemo(() => {
        const result: Choice[] = [];
        for (const section of outline.sections) {
            if (unit === 'section' && section.items.length) {
                result.push({
                    target: { section: section.id },
                    label: `${result.length + 1}. ${section.name || t('contents.unnamedSection')}`,
                    milestone: section.milestone,
                });
            } else if (unit === 'chapter') {
                for (const item of section.items) {
                    result.push({
                        target: { item: item.id },
                        label: `${result.length + 1}. ${item.title || t('untitledChapter')}`,
                        milestone: item.milestone,
                    });
                }
            }
        }
        return result;
    }, [unit, outline.sections, t]);
    const selected = options.find(({ target }) => targetId(target) === picked) ?? options[0];

    return (
        <ManageCard
            title={t('settings.progress')}
            data-testid='creator-milestones'
            action={
                unit !== 'off' && (
                    <Typography variant='body2' color='text.secondary'>
                        {t('milestones.count', { count: options.length })}
                    </Typography>
                )
            }
        >
            <Stack sx={{ gap: 2 }}>
                <SettingRow label={t('milestones.tab')} hint={t(`milestones.${unit}Hint`)}>
                    <ToggleButtonGroup
                        fullWidth
                        exclusive
                        size='small'
                        color='primary'
                        aria-label={t('milestones.mode')}
                        value={unit}
                        onChange={(_, next: MilestoneMode | null) => {
                            if (
                                next &&
                                apply({
                                    type: 'setCourseSettings',
                                    settings: { milestoneMode: next },
                                })
                            ) {
                                setPicked(undefined);
                            }
                        }}
                    >
                        {(['off', 'chapter', 'section'] as const).map((option) => (
                            <ToggleButton key={option} value={option}>
                                {t(`milestones.${option}`)}
                            </ToggleButton>
                        ))}
                    </ToggleButtonGroup>
                </SettingRow>
                {selected && (
                    <>
                        <Divider />
                        <Autocomplete
                            disableClearable
                            options={options}
                            value={selected}
                            onChange={(_, option) => setPicked(targetId(option.target))}
                            renderInput={(params) => (
                                <TextField {...params} label={t('milestones.edit')} />
                            )}
                        />
                        {(['description', 'tasks'] as const).map((field) => (
                            <CommitField
                                key={field}
                                fieldDraft={draftFor(selected.target, field)}
                                label={t(`milestones.${field}`)}
                                helperText={
                                    field === 'tasks' ? t('milestones.tasksHelp') : undefined
                                }
                                multiline
                                minRows={2}
                                slotProps={{ htmlInput: { maxLength: MILESTONE_TEXT_LIMIT } }}
                                value={selected.milestone?.[field] ?? ''}
                                onCommit={(value) => {
                                    const milestone = { [field]: value };
                                    return 'item' in selected.target
                                        ? apply({
                                              type: 'setItemMilestone',
                                              ...selected.target,
                                              milestone,
                                          })
                                        : apply({
                                              type: 'setSectionMilestone',
                                              ...selected.target,
                                              milestone,
                                          });
                                }}
                            />
                        ))}
                    </>
                )}
                {unit !== 'off' && !selected && (
                    <Typography variant='body2'>{t('milestones.empty')}</Typography>
                )}
            </Stack>
        </ManageCard>
    );
}

function targetId(target: Target) {
    return 'item' in target ? target.item : target.section;
}
