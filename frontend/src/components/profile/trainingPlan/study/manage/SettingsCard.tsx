import {
    Checkbox,
    Divider,
    FormControl,
    FormControlLabel,
    FormGroup,
    MenuItem,
    Select,
    Stack,
    Switch,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { ComponentProps, useId } from 'react';
import {
    Audience,
    CourseEditor,
    CourseOutline,
    DEFAULT_OFFERED_MODES,
    EditOp,
    ITEM_MODES,
    OFFERED_MODES,
    OfferedMode,
} from '../courseEditor';
import { DeleteCourseButton, DeleteResult } from './DeleteCourseButton';
import { ManageCard } from './ManageCard';
import { MilestoneSettingsCard } from './MilestoneSettingsCard';
import { SettingRow } from './SettingRow';

const AUDIENCES: Audience[] = ['editors', 'members'];

/**
 * The deployed server accepts only these modes in a course's list. Offer the others here once
 * courseService/set accepts them in every environment.
 */
const COURSE_MODES = ['read', 'solve', 'book'] as const satisfies readonly OfferedMode[];

export interface SettingsCardProps {
    apply: CourseEditor['apply'];
    commitField: (op: EditOp) => boolean;
    outline: CourseOutline;
    draftFor: ComponentProps<typeof MilestoneSettingsCard>['draftFor'];
    /** Only owners of saved courses can delete them here. */
    onDelete?: () => Promise<DeleteResult>;
    onDeleted: () => void;
}

function StudentModes({ outline, apply }: Pick<SettingsCardProps, 'outline' | 'apply'>) {
    const t = useTranslations('study.manage');
    const help = useId();
    const storedModes = outline.settings.offeredModes ?? DEFAULT_OFFERED_MODES;
    const practice = storedModes.includes('solve');
    const modeChoice = storedModes.includes('book')
        ? 'withBook'
        : storedModes.includes('read')
          ? practice
              ? 'both'
              : 'read'
          : practice
            ? 'solve'
            : 'own';

    function setModeOffered(mode: OfferedMode, checked: boolean) {
        // Keep a stored mode that this card does not show.
        const selected = OFFERED_MODES.filter((choice) =>
            choice === mode ? checked : storedModes.includes(choice),
        );
        const isDefault =
            selected.length === DEFAULT_OFFERED_MODES.length &&
            DEFAULT_OFFERED_MODES.every((mode) => selected.includes(mode));
        apply({
            type: 'setCourseSettings',
            settings: { offeredModes: isDefault ? undefined : selected },
        });
    }

    return (
        <FormControl
            component='fieldset'
            fullWidth
            aria-label={t('settings.offeredModes')}
            aria-describedby={help}
        >
            <SettingRow
                hintId={help}
                label={t('settings.offeredModes')}
                hint={t(`settings.offeredModesHelp.${modeChoice}`)}
                inline
            >
                <Switch
                    checked={storedModes.length > 0}
                    slotProps={{
                        input: {
                            'aria-label': t('settings.studentsCanSwitchModes'),
                            'aria-describedby': help,
                        },
                    }}
                    onChange={(_, checked) =>
                        apply({
                            type: 'setCourseSettings',
                            settings: { offeredModes: checked ? undefined : [] },
                        })
                    }
                />
            </SettingRow>
            {storedModes.length > 0 && (
                <FormGroup row sx={{ gap: 1, mt: 1.75 }}>
                    {COURSE_MODES.map((mode) => {
                        const checked = storedModes.includes(mode);
                        return (
                            <FormControlLabel
                                key={mode}
                                label={
                                    <Typography variant='body2'>{t(`modes.${mode}`)}</Typography>
                                }
                                sx={{
                                    m: 0,
                                    pr: 1.5,
                                    border: 1,
                                    borderRadius: 2,
                                    borderColor: checked ? 'primary.main' : 'divider',
                                    bgcolor: checked ? 'action.selected' : undefined,
                                    color: checked ? 'primary.main' : 'text.primary',
                                    '&:hover': { bgcolor: 'action.hover' },
                                }}
                                control={
                                    <Checkbox
                                        size='small'
                                        checked={checked}
                                        onChange={(_, next) => setModeOffered(mode, next)}
                                    />
                                }
                            />
                        );
                    })}
                </FormGroup>
            )}
        </FormControl>
    );
}

export function SettingsCard({
    apply,
    commitField,
    outline,
    draftFor,
    onDelete,
    onDeleted,
}: SettingsCardProps) {
    const t = useTranslations('study.manage');
    const exportHelp = useId();
    const { settings, family } = outline;
    const items = outline.sections.reduce((n, section) => n + section.items.length, 0);
    return (
        <Stack sx={{ gap: 2.5, width: 1, maxWidth: 980, mx: 'auto' }}>
            <ManageCard title={t('settings.learningModes')}>
                <SettingRow
                    label={t('settings.defaultMode')}
                    hint={
                        <>
                            {!settings.defaultMode && t('settings.automaticHelper') + ' '}
                            {t('settings.defaultModeHelper')}
                        </>
                    }
                >
                    <Select
                        value={settings.defaultMode ?? 'auto'}
                        size='small'
                        inputProps={{ 'aria-label': t('settings.defaultMode') }}
                        onChange={({ target: { value } }) =>
                            apply({
                                type: 'setCourseSettings',
                                settings: { defaultMode: value === 'auto' ? undefined : value },
                            })
                        }
                    >
                        <MenuItem value='auto'>{t('settings.automatic')}</MenuItem>
                        {ITEM_MODES.map((mode) => (
                            <MenuItem key={mode} value={mode}>
                                {t(`modes.${mode}`)}
                            </MenuItem>
                        ))}
                    </Select>
                </SettingRow>
                <Divider sx={{ my: 2.5 }} />
                <StudentModes outline={outline} apply={apply} />
            </ManageCard>
            <ManageCard title={t('settings.access')}>
                <SettingRow label={t('settings.whoCanOpen')} hint={t('settings.accessHint')}>
                    <Select
                        size='small'
                        value={settings.audience}
                        inputProps={{ 'aria-label': t('settings.whoCanOpen') }}
                        onChange={({ target: { value } }) =>
                            apply({ type: 'setCourseSettings', settings: { audience: value } })
                        }
                    >
                        {AUDIENCES.map((audience) => (
                            <MenuItem key={audience} value={audience}>
                                {t(`audiences.${family}.${audience}`)}
                            </MenuItem>
                        ))}
                    </Select>
                </SettingRow>
                <Divider sx={{ my: 2.5 }} />
                <SettingRow
                    hintId={exportHelp}
                    label={t('settings.allowExport')}
                    hint={t(
                        settings.allowExport ? 'settings.exportEnabled' : 'settings.exportDisabled',
                    )}
                    inline
                >
                    <Switch
                        checked={settings.allowExport}
                        slotProps={{
                            input: {
                                'aria-label': t('settings.allowExport'),
                                'aria-describedby': exportHelp,
                            },
                        }}
                        onChange={(_, allowExport) =>
                            apply({ type: 'setCourseSettings', settings: { allowExport } })
                        }
                    />
                </SettingRow>
            </ManageCard>
            <MilestoneSettingsCard outline={outline} apply={commitField} draftFor={draftFor} />
            {onDelete && (
                <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    sx={{
                        gap: 1.5,
                        alignItems: { xs: 'start', sm: 'center' },
                        justifyContent: 'space-between',
                        px: { xs: 2, sm: 3 },
                    }}
                >
                    <Typography variant='body2' color='text.secondary'>
                        {t('settings.deleteHint')}
                    </Typography>
                    <DeleteCourseButton
                        name={settings.name}
                        chapters={items}
                        label={t('settings.delete')}
                        variant='outlined'
                        onDelete={onDelete}
                        onDeleted={onDeleted}
                    />
                </Stack>
            )}
        </Stack>
    );
}
