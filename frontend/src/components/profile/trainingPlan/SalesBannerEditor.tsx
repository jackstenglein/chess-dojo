import { setSaleBanner } from '@/api/saleBannerApi';
import {
    SALE_BANNER_CODE_MAX,
    SALE_BANNER_MESSAGE_MAX,
    SaleBannerFields,
} from '@jackstenglein/chess-dojo-common/src/saleBanner/api';
import {
    Alert,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    Stack,
    Switch,
    TextField,
} from '@mui/material';
import { DateTimePicker } from '@mui/x-date-pickers-pro';
import { DateTime } from 'luxon';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

/** The admin's dialog for editing the sale banner. */
export function SalesBannerEditor({
    banner,
    onClose,
    onSaved,
}: {
    /** The banner as currently shown. */
    banner: SaleBannerFields;
    onClose: () => void;
    /** Called with the banner once it is saved. */
    onSaved: (banner: SaleBannerFields) => void;
}) {
    const t = useTranslations('profile.trainingPlan.saleBanner.editor');
    const [enabled, setEnabled] = useState(banner.enabled);
    const [message, setMessage] = useState(banner.message);
    const [code, setCode] = useState(banner.code);
    const [startsAt, setStartsAt] = useState<DateTime | null>(DateTime.fromISO(banner.startsAt));
    const [endsAt, setEndsAt] = useState<DateTime | null>(DateTime.fromISO(banner.endsAt));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const datesValid = !!startsAt?.isValid && !!endsAt?.isValid && startsAt < endsAt;
    const valid = message.trim().length > 0 && datesValid;

    const save = async () => {
        if (!valid || !startsAt || !endsAt) {
            return;
        }
        setSaving(true);
        setError('');
        try {
            const resp = await setSaleBanner({
                enabled,
                message: message.trim(),
                code: code.trim(),
                startsAt: startsAt.toUTC().toISO() ?? '',
                endsAt: endsAt.toUTC().toISO() ?? '',
            });
            onSaved(resp.data);
        } catch {
            setError(t('saveError'));
            setSaving(false);
        }
    };

    return (
        <Dialog open onClose={saving ? undefined : onClose} fullWidth maxWidth='sm'>
            <DialogTitle>{t('title')}</DialogTitle>
            <DialogContent>
                <Stack spacing={2.5} sx={{ pt: 1 }}>
                    <FormControlLabel
                        control={
                            <Switch
                                checked={enabled}
                                onChange={(e) => setEnabled(e.target.checked)}
                            />
                        }
                        label={t('enabled')}
                    />
                    <TextField
                        label={t('message')}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        helperText={t('messageHelp')}
                        error={message.trim().length === 0}
                        slotProps={{ htmlInput: { maxLength: SALE_BANNER_MESSAGE_MAX } }}
                        fullWidth
                    />
                    <TextField
                        label={t('code')}
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        helperText={t('codeHelp')}
                        slotProps={{ htmlInput: { maxLength: SALE_BANNER_CODE_MAX } }}
                        fullWidth
                    />
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                        <DateTimePicker
                            label={t('startsAt')}
                            value={startsAt}
                            onChange={setStartsAt}
                            slotProps={{ textField: { fullWidth: true } }}
                        />
                        <DateTimePicker
                            label={t('endsAt')}
                            value={endsAt}
                            onChange={setEndsAt}
                            slotProps={{
                                textField: {
                                    fullWidth: true,
                                    error: !datesValid,
                                    helperText: datesValid ? undefined : t('datesError'),
                                },
                            }}
                        />
                    </Stack>
                    {error && <Alert severity='error'>{error}</Alert>}
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} disabled={saving}>
                    {t('cancel')}
                </Button>
                <Button onClick={() => void save()} disabled={!valid || saving}>
                    {t('save')}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
