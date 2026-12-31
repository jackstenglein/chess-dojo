import {
    FormControl,
    InputLabel,
    MenuItem,
    Select,
    Stack,
    SxProps,
    Theme,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { ReactNode } from 'react';
import type { InheritedMode } from '../book';
import { ITEM_MODES, ItemSettings } from '../courseEditor';

export const MODE_CHOICES: ItemSettings['mode'][] = ['inherit', ...ITEM_MODES];
export const SIDE_CHOICES: ItemSettings['side'][] = ['white', 'black', 'auto'];

type Look = 'cell' | 'field' | 'compact' | 'action';

interface ChoiceSelectProps<T extends string> {
    look: Look;
    label: string;
    /** Shown beside the label of a compact select. */
    help?: ReactNode;
    /** In action mode, leave the value empty to show the label until the user chooses an option. */
    value: T | '';
    choices: T[];
    labelOf: (choice: T) => string;
    onChange: (choice: T) => void;
    disabled?: boolean;
    sx?: SxProps<Theme>;
}

function ChoiceSelect<T extends string>({
    look,
    label,
    help,
    value,
    choices,
    labelOf,
    onChange,
    disabled,
    sx,
}: ChoiceSelectProps<T>) {
    const options = choices.map((choice) => (
        <MenuItem key={choice} value={choice}>
            {labelOf(choice)}
        </MenuItem>
    ));
    if (look === 'field') {
        return (
            <FormControl fullWidth sx={sx} disabled={disabled}>
                <InputLabel>{label}</InputLabel>
                <Select
                    label={label}
                    value={value}
                    onChange={(event) => onChange(event.target.value as T)}
                    inputProps={{ 'aria-label': label }}
                >
                    {options}
                </Select>
            </FormControl>
        );
    }
    if (look === 'compact') {
        return (
            <Stack sx={{ minWidth: 0, ...sx }}>
                <Stack direction='row' sx={{ alignItems: 'center', flexGrow: 1, minHeight: 26 }}>
                    <Typography variant='caption' color='text.secondary'>
                        {label}
                    </Typography>
                    {help}
                </Stack>
                <Select
                    size='small'
                    value={value}
                    disabled={disabled}
                    onChange={(event) => onChange(event.target.value as T)}
                    inputProps={{ 'aria-label': label }}
                    sx={{
                        // Match the specificity of MUI's arrow padding rule.
                        '& .MuiSelect-select.MuiSelect-outlined.MuiInputBase-input': {
                            typography: 'body2',
                            py: '5px',
                            pl: 1,
                            pr: 3,
                            '@media (pointer: coarse)': { py: '11px' },
                        },
                        '& .MuiSelect-icon': { right: 1 },
                    }}
                >
                    {options}
                </Select>
            </Stack>
        );
    }
    if (look === 'action') {
        return (
            <Select
                size='small'
                displayEmpty
                value=''
                disabled={disabled}
                onChange={(event) => onChange(event.target.value as T)}
                renderValue={() => label}
                inputProps={{ 'aria-label': label }}
                sx={{ minWidth: 132, ...sx }}
            >
                {options}
            </Select>
        );
    }
    return (
        <Select
            variant='standard'
            disableUnderline
            value={value}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value as T)}
            inputProps={{ 'aria-label': label }}
            // Keep the grid from using Space and the arrow keys to navigate cells.
            onKeyDown={(event) => event.stopPropagation()}
            sx={{ fontSize: 'body2.fontSize', ...sx }}
        >
            {options}
        </Select>
    );
}

interface ItemSelectProps<T extends string> {
    look: Look;
    value: T | '';
    onChange: (choice: T) => void;
    label?: string;
    help?: ReactNode;
    disabled?: boolean;
    sx?: SxProps<Theme>;
}

export function ModeSelect({
    inherited,
    ...props
}: ItemSelectProps<ItemSettings['mode']> & {
    /** Omit when selected chapters inherit different modes. */
    inherited?: InheritedMode;
}) {
    const t = useTranslations('study.manage');
    return (
        <ChoiceSelect
            {...props}
            label={props.label ?? t('mode')}
            choices={MODE_CHOICES}
            labelOf={(mode) =>
                mode === 'inherit' && inherited
                    ? t(`modeDefaults.${inherited.from}`, { mode: t(`modes.${inherited.mode}`) })
                    : t(`modes.${mode}`)
            }
        />
    );
}

export function SideSelect(props: ItemSelectProps<ItemSettings['side']>) {
    const t = useTranslations('study.manage');
    return (
        <ChoiceSelect
            {...props}
            label={props.label ?? t('side')}
            choices={SIDE_CHOICES}
            labelOf={(side) => t(`sides.${side}`)}
        />
    );
}

export function CompactSelect<T extends string>(
    props: Omit<ChoiceSelectProps<T>, 'look'> & { look?: never },
) {
    return <ChoiceSelect {...props} look='compact' />;
}

export function FieldSelect<T extends string>(
    props: Omit<ChoiceSelectProps<T>, 'look'> & { look?: never },
) {
    return <ChoiceSelect {...props} look='field' />;
}
