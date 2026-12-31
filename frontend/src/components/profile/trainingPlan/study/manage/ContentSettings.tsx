import {
    AutoStoriesOutlined,
    Check,
    ExpandMore,
    ExtensionOutlined,
    MenuBookOutlined,
    PsychologyOutlined,
    SchoolOutlined,
    SettingsOutlined,
} from '@mui/icons-material';
import { Box, ListItemIcon, ListItemText, MenuItem, Select, Stack } from '@mui/material';
import { useTranslations } from 'next-intl';
import { memo } from 'react';
import { ItemId, ItemSettings } from '../courseEditor';
import type { ContentsCardProps } from './ContentsCard';
import { MODE_CHOICES, SIDE_CHOICES } from './ItemSelects';

const modes = {
    book: { Icon: MenuBookOutlined, color: 'warning.main' },
    lesson: { Icon: SchoolOutlined, color: 'primary.main' },
    read: { Icon: AutoStoriesOutlined, color: 'success.main' },
    solve: { Icon: ExtensionOutlined, color: 'secondary.main' },
    memorize: { Icon: PsychologyOutlined, color: 'error.main' },
    inherit: { Icon: SettingsOutlined, color: 'text.secondary' },
};

type Choice = ItemSettings['mode'] | ItemSettings['side'];

function ChoiceIcon({ choice }: { choice: Choice }) {
    if (choice === 'white' || choice === 'black' || choice === 'auto') {
        return (
            <Box
                component='span'
                sx={{
                    width: 14,
                    height: 14,
                    borderRadius: '50%',
                    flexShrink: 0,
                    border: 1,
                    borderColor: 'text.secondary',
                    background:
                        choice === 'auto'
                            ? 'linear-gradient(90deg, white 50%, #181818 50%)'
                            : choice,
                }}
            />
        );
    }
    const { Icon, color } = modes[choice];
    return <Icon sx={{ color, fontSize: 17 }} />;
}

function Setting<V extends Choice>({
    label,
    choices,
    actionIcon,
    value,
    name,
    onChange,
}: {
    label: string;
    choices: V[];
    actionIcon: Choice;
    value?: V;
    name: (value: V) => string;
    onChange: (choice: V) => void;
}) {
    const t = useTranslations('study.manage.contents');
    const description = (choice: Choice) => t(`descriptions.${choice}`);
    return (
        <Select
            variant='standard'
            disableUnderline
            displayEmpty
            value={value ?? ''}
            inputProps={{ 'aria-label': label }}
            IconComponent={ExpandMore}
            renderValue={() => (
                <Stack
                    direction='row'
                    sx={{
                        gap: 0.8,
                        alignItems: 'center',
                        color: value === 'auto' ? 'text.secondary' : 'inherit',
                    }}
                >
                    <ChoiceIcon choice={value ?? actionIcon} />
                    <Box component='span' sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
                        {value ? name(value) : label}
                    </Box>
                </Stack>
            )}
            onChange={(event) => {
                const choice = choices.find((v) => v === event.target.value);
                if (choice) onChange(choice);
            }}
            sx={{
                maxWidth: 1,
                borderRadius: 1,
                typography: 'body2',
                '&:hover': { bgcolor: 'action.hover' },
                '& .MuiSelect-icon': {
                    fontSize: 16,
                    top: 'calc(50% - 8px)',
                    display: { xs: 'none', sm: 'block' },
                },
                '& .MuiSelect-select.MuiInputBase-input': {
                    py: 0.8,
                    pl: { xs: 0, sm: 0.75 },
                    pr: { xs: 0.5, sm: 2.5 },
                    fontSize: { xs: '0.775rem', sm: '0.875rem' },
                },
            }}
        >
            {choices.map((choice) => (
                <MenuItem key={choice} value={choice} aria-label={name(choice)} sx={{ gap: 1 }}>
                    <ListItemIcon sx={{ minWidth: '20px !important' }}>
                        <ChoiceIcon choice={choice} />
                    </ListItemIcon>
                    <ListItemText
                        primary={name(choice)}
                        secondary={description(choice)}
                        sx={{ whiteSpace: 'normal' }}
                    />
                    {choice === value && <Check fontSize='small' color='primary' />}
                </MenuItem>
            ))}
        </Select>
    );
}

export const ContentSettings = memo(function ContentSettings({
    target,
    mode,
    side,
    apply,
}: {
    target: ItemId | ItemId[];
    mode?: ItemSettings['mode'];
    side?: ItemSettings['side'];
    apply: ContentsCardProps['apply'];
}) {
    const t = useTranslations('study.manage');
    const bulk = Array.isArray(target);
    const change = (settings: Partial<ItemSettings>) =>
        apply({ type: 'setItemSettings', items: bulk ? target : [target], settings });

    return (
        <>
            <Box
                role={bulk ? undefined : 'cell'}
                sx={{ minWidth: 0, gridColumn: { xs: '4', sm: 'auto' } }}
            >
                <Setting
                    label={t(bulk ? 'contents.setMode' : 'mode')}
                    choices={MODE_CHOICES}
                    actionIcon='lesson'
                    value={mode}
                    name={(mode) => t(`modes.${mode}`)}
                    onChange={(mode) => change({ mode })}
                />
            </Box>
            <Box
                role={bulk ? undefined : 'cell'}
                sx={{ minWidth: 0, gridColumn: { xs: '5 / -1', sm: 'auto' } }}
            >
                <Setting
                    label={t(bulk ? 'contents.setSide' : 'side')}
                    choices={SIDE_CHOICES}
                    actionIcon='auto'
                    value={side}
                    name={(side) => t(`sides.${side}`)}
                    onChange={(side) => change({ side })}
                />
            </Box>
        </>
    );
});
