import { FormControl, FormControlLabel, FormHelperText, Switch } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

export function AdvancedSwitch({
    advanced,
    onAdvancedChange,
    count = 0,
}: {
    advanced: boolean;
    onAdvancedChange: (enabled: boolean) => void;
    count?: number;
}) {
    const t = useTranslations('study.manage');
    const description = useId();
    const showCount = !advanced && count > 0;
    return (
        <FormControl>
            <FormControlLabel
                sx={{ m: 0 }}
                label={t('advanced')}
                control={
                    <Switch
                        checked={advanced}
                        onChange={(_, checked) => onAdvancedChange(checked)}
                        slotProps={{
                            input: { 'aria-describedby': showCount ? description : undefined },
                        }}
                    />
                }
            />
            {showCount && (
                <FormHelperText id={description}>{t('advancedCount', { count })}</FormHelperText>
            )}
        </FormControl>
    );
}
