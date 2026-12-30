import { SwapHoriz } from '@mui/icons-material';
import { IconButton, Stack, StackProps, TextField, Tooltip } from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers-pro';
import { useTranslations } from 'next-intl';
import { KeyboardEvent, useRef } from 'react';
import { EditableGameInfo } from './gameInfo';

const digits = (value: string) => value.replace(/\D/g, '').slice(0, 3);

/**
 * The fields to fill in a game's info: players, tournament, date and time control.
 * @param narrow Whether to always show one field per row, for narrow panels.
 * @param autoFocus Whether to start in Black's name, as White's is filled in with the user's.
 */
export function GameInfoFields({
    info,
    onChange,
    narrow,
    autoFocus,
}: {
    info: EditableGameInfo;
    onChange: (values: Partial<EditableGameInfo>) => void;
    narrow?: boolean;
    autoFocus?: boolean;
}) {
    const t = useTranslations('games.edit.info');
    const blackRef = useRef<HTMLInputElement>(null);
    const row: Pick<StackProps, 'direction' | 'spacing'> = narrow
        ? { direction: 'column', spacing: 2 }
        : { direction: { xs: 'column', sm: 'row' }, spacing: { xs: 2, sm: 1 } };

    const onWhiteKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            blackRef.current?.focus();
        }
    };

    return (
        <Stack spacing={2}>
            <Stack direction='row' spacing={1} sx={{ alignItems: 'center' }}>
                <Stack {...row} sx={{ flexGrow: 1 }}>
                    <TextField
                        fullWidth
                        data-testid='white'
                        label={t('white')}
                        value={info.white}
                        onChange={(e) => onChange({ white: e.target.value })}
                        onKeyDown={onWhiteKeyDown}
                    />
                    <TextField
                        autoFocus={autoFocus}
                        fullWidth
                        data-testid='black'
                        label={t('black')}
                        value={info.black}
                        onChange={(e) => onChange({ black: e.target.value })}
                        inputRef={blackRef}
                    />
                </Stack>
                <Tooltip title={t('swap')}>
                    <IconButton
                        aria-label={t('swap')}
                        onClick={() => onChange({ white: info.black, black: info.white })}
                    >
                        <SwapHoriz
                            sx={{ rotate: narrow ? '90deg' : { xs: '90deg', sm: '0deg' } }}
                        />
                    </IconButton>
                </Tooltip>
            </Stack>
            <TextField
                label={t('tournament')}
                value={info.tournament}
                onChange={(e) => onChange({ tournament: e.target.value })}
            />
            <DatePicker
                label={t('date')}
                disableFuture
                value={info.date}
                onChange={(date) => onChange({ date })}
                slotProps={{
                    textField: { id: 'date', fullWidth: true },
                    field: { clearable: true },
                }}
            />
            <Stack {...row}>
                <TextField
                    fullWidth
                    label={t('minutes')}
                    value={info.minutes}
                    onChange={(e) => onChange({ minutes: digits(e.target.value) })}
                    slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                />
                <TextField
                    fullWidth
                    label={t('increment')}
                    value={info.increment}
                    onChange={(e) => onChange({ increment: digits(e.target.value) })}
                    slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                />
            </Stack>
        </Stack>
    );
}
