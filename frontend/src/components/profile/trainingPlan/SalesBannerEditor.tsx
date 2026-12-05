import { setSaleBanner } from '@/api/saleBannerApi';
import {
    SALE_BANNER_CODE_MAX,
    SALE_BANNER_LINK_LABEL_MAX,
    SALE_BANNER_MESSAGE_MAX,
    SALE_BANNER_PAID_TIERS,
    SaleBannerAudience,
    SaleBannerFields,
} from '@jackstenglein/chess-dojo-common/src/saleBanner/api';
import {
    Alert,
    Button,
    Checkbox,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    FormGroup,
    FormHelperText,
    MenuItem,
    Stack,
    Switch,
    TextField,
} from '@mui/material';
import { DateTimePicker } from '@mui/x-date-pickers-pro';
import { DateTime } from 'luxon';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

/** The "Who sees it" choices. Hidden saves the banner turned off. */
type Visibility = SaleBannerAudience | 'hidden';

const VISIBILITIES: Visibility[] = ['free', 'paid', 'all', 'hidden'];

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
    const tAudience = useTranslations('profile.trainingPlan.saleBanner.audience');
    const [visibility, setVisibility] = useState<Visibility>(
        banner.enabled ? banner.audience : 'hidden',
    );
    // The audience kept while hidden, so hiding and showing again keeps it.
    const [audience, setAudience] = useState<SaleBannerAudience>(banner.audience);
    const [paidTiers, setPaidTiers] = useState<string[]>(
        banner.paidTiers.length ? banner.paidTiers : [...SALE_BANNER_PAID_TIERS],
    );
    const [message, setMessage] = useState(banner.message);
    const [hasCode, setHasCode] = useState(!!banner.code);
    const [code, setCode] = useState(banner.code);
    const [hasLink, setHasLink] = useState(!!banner.linkUrl);
    const [linkUrl, setLinkUrl] = useState(banner.linkUrl);
    const [linkLabel, setLinkLabel] = useState(banner.linkLabel);
    const [dismissible, setDismissible] = useState(banner.dismissible);
    const [startsAt, setStartsAt] = useState<DateTime | null>(DateTime.fromISO(banner.startsAt));
    const [endsAt, setEndsAt] = useState<DateTime | null>(DateTime.fromISO(banner.endsAt));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const datesValid = !!startsAt?.isValid && !!endsAt?.isValid && startsAt < endsAt;
    const noTiers = visibility === 'paid' && paidTiers.length === 0;
    const codeMissing = hasCode && !code.trim();
    const urlInvalid = hasLink && !/^(\/|https?:\/\/)/.test(linkUrl.trim());
    const labelMissing = hasLink && !linkLabel.trim();
    const valid =
        message.trim().length > 0 &&
        datesValid &&
        !noTiers &&
        !codeMissing &&
        !urlInvalid &&
        !labelMissing;

    const save = async () => {
        if (!valid || !startsAt || !endsAt) {
            return;
        }
        setSaving(true);
        setError('');
        try {
            const resp = await setSaleBanner({
                enabled: visibility !== 'hidden',
                audience,
                // Every paid tier is saved as none, so new tiers are included.
                paidTiers:
                    audience === 'paid' && paidTiers.length < SALE_BANNER_PAID_TIERS.length
                        ? SALE_BANNER_PAID_TIERS.filter((tr) => paidTiers.includes(tr))
                        : [],
                message: message.trim(),
                code: hasCode ? code.trim() : '',
                linkUrl: hasLink ? linkUrl.trim() : '',
                linkLabel: hasLink ? linkLabel.trim() : '',
                dismissible,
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
                    <TextField
                        select
                        label={t('visibility')}
                        value={visibility}
                        onChange={(e) => {
                            const v = e.target.value as Visibility;
                            setVisibility(v);
                            if (v !== 'hidden') {
                                setAudience(v);
                            }
                        }}
                        helperText={visibility === 'hidden' ? t('hiddenHelp') : undefined}
                        fullWidth
                    >
                        {VISIBILITIES.map((v) => (
                            <MenuItem key={v} value={v}>
                                {v === 'hidden' ? t('hidden') : tAudience(v)}
                            </MenuItem>
                        ))}
                    </TextField>
                    {visibility === 'paid' && (
                        <Stack sx={{ mt: '8px !important' }}>
                            <FormGroup row>
                                {SALE_BANNER_PAID_TIERS.map((tier) => (
                                    <FormControlLabel
                                        key={tier}
                                        label={tAudience(`tiers.${tier}`)}
                                        control={
                                            <Checkbox
                                                checked={paidTiers.includes(tier)}
                                                onChange={(e) =>
                                                    setPaidTiers(
                                                        e.target.checked
                                                            ? [...paidTiers, tier]
                                                            : paidTiers.filter((tr) => tr !== tier),
                                                    )
                                                }
                                            />
                                        }
                                    />
                                ))}
                            </FormGroup>
                            {noTiers && <FormHelperText error>{t('noTiers')}</FormHelperText>}
                        </Stack>
                    )}
                    <TextField
                        label={t('message')}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        helperText={t('messageHelp')}
                        error={message.trim().length === 0}
                        slotProps={{ htmlInput: { maxLength: SALE_BANNER_MESSAGE_MAX } }}
                        fullWidth
                    />
                    <Stack spacing={1}>
                        <FormControlLabel
                            control={
                                <Switch
                                    checked={hasCode}
                                    onChange={(e) => setHasCode(e.target.checked)}
                                />
                            }
                            label={t('hasCode')}
                        />
                        {hasCode && (
                            <TextField
                                label={t('code')}
                                value={code}
                                onChange={(e) => setCode(e.target.value)}
                                helperText={t('codeHelp')}
                                error={codeMissing}
                                slotProps={{ htmlInput: { maxLength: SALE_BANNER_CODE_MAX } }}
                                fullWidth
                            />
                        )}
                    </Stack>
                    <Stack spacing={1}>
                        <FormControlLabel
                            control={
                                <Switch
                                    checked={hasLink}
                                    onChange={(e) => setHasLink(e.target.checked)}
                                />
                            }
                            label={t('hasLink')}
                        />
                        {hasLink && (
                            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                                <TextField
                                    label={t('linkUrl')}
                                    value={linkUrl}
                                    onChange={(e) => setLinkUrl(e.target.value)}
                                    helperText={urlInvalid ? t('linkUrlError') : t('linkUrlHelp')}
                                    error={urlInvalid}
                                    placeholder='https://www.chessdojo.club/prices'
                                    sx={{ flex: 2 }}
                                />
                                <TextField
                                    label={t('linkLabel')}
                                    value={linkLabel}
                                    onChange={(e) => setLinkLabel(e.target.value)}
                                    error={labelMissing}
                                    placeholder={t('linkLabelPlaceholder')}
                                    slotProps={{
                                        htmlInput: { maxLength: SALE_BANNER_LINK_LABEL_MAX },
                                    }}
                                    sx={{ flex: 1 }}
                                />
                            </Stack>
                        )}
                    </Stack>
                    <FormControlLabel
                        control={
                            <Switch
                                checked={dismissible}
                                onChange={(e) => setDismissible(e.target.checked)}
                            />
                        }
                        label={t('dismissible')}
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
