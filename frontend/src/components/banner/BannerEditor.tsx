import { createBanner, updateBanner } from '@/api/bannerApi';
import {
    Banner,
    BANNER_CODE_MAX,
    BANNER_COLORS,
    BANNER_LINK_LABEL_MAX,
    BANNER_MESSAGE_MAX,
    BANNER_PAID_TIERS,
    BannerAudience,
    BannerColor,
    BannerFields,
} from '@jackstenglein/chess-dojo-common/src/banner/api';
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
    FormLabel,
    MenuItem,
    Stack,
    Switch,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
} from '@mui/material';
import { DateTimePicker } from '@mui/x-date-pickers-pro';
import { DateTime } from 'luxon';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { BANNER_PALETTE, BannerStrip } from './BannerStrip';

/** Whether members can close a banner: not at all, for good, or for a day at a time. */
type Closing = 'never' | 'forever' | 'daily';
const CLOSINGS: Closing[] = ['never', 'forever', 'daily'];

function closingOf(banner: Pick<BannerFields, 'dismissible' | 'reappearsDaily'>): Closing {
    if (!banner.dismissible) {
        return 'never';
    }
    return banner.reappearsDaily ? 'daily' : 'forever';
}

/** The "Who sees it" choices. Hidden saves the banner turned off. */
type Visibility = BannerAudience | 'hidden';

const VISIBILITIES: Visibility[] = ['free', 'paid', 'all', 'hidden'];

/** Returns the fields of a new banner: shown to free members for a week from now. */
export function newBannerFields(color: BannerColor = 'orange'): BannerFields {
    const now = DateTime.now().startOf('minute');
    return {
        enabled: true,
        audience: 'free',
        paidTiers: [],
        message: '',
        code: '',
        linkUrl: '',
        linkLabel: '',
        dismissible: true,
        reappearsDaily: false,
        showToVisitors: false,
        color,
        startsAt: now.toUTC().toISO() ?? '',
        endsAt: now.plus({ weeks: 1 }).toUTC().toISO() ?? '',
    };
}

/** The admin's dialog for making a new banner or editing one. */
export function BannerEditor({
    banner,
    onClose,
    onSaved,
}: {
    /** The banner to edit, or the starting fields of a new one. */
    banner: Banner | BannerFields;
    onClose: () => void;
    /** Called with the banner once it is saved. */
    onSaved: (banner: Banner) => void;
}) {
    const t = useTranslations('banner.editor');
    const tAudience = useTranslations('banner.audience');
    const tColors = useTranslations('banner.colors');
    const id = 'id' in banner ? banner.id : undefined;
    const [visibility, setVisibility] = useState<Visibility>(
        banner.enabled ? banner.audience : 'hidden',
    );
    // The audience kept while hidden, so hiding and showing again keeps it.
    const [audience, setAudience] = useState<BannerAudience>(banner.audience);
    const [paidTiers, setPaidTiers] = useState<string[]>(
        banner.paidTiers.length ? banner.paidTiers : [...BANNER_PAID_TIERS],
    );
    const [message, setMessage] = useState(banner.message);
    const [hasCode, setHasCode] = useState(!!banner.code);
    const [code, setCode] = useState(banner.code);
    const [hasLink, setHasLink] = useState(!!banner.linkUrl);
    const [linkUrl, setLinkUrl] = useState(banner.linkUrl);
    const [linkLabel, setLinkLabel] = useState(banner.linkLabel);
    const [closing, setClosing] = useState<Closing>(closingOf(banner));
    // Banners saved before this option lack it.
    const [showToVisitors, setShowToVisitors] = useState(banner.showToVisitors ?? false);
    const [color, setColor] = useState<BannerColor>(banner.color);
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
            const fields: BannerFields = {
                enabled: visibility !== 'hidden',
                audience,
                // Every paid tier is saved as none, so new tiers are included.
                paidTiers:
                    audience === 'paid' && paidTiers.length < BANNER_PAID_TIERS.length
                        ? BANNER_PAID_TIERS.filter((tr) => paidTiers.includes(tr))
                        : [],
                message: message.trim(),
                code: hasCode ? code.trim() : '',
                linkUrl: hasLink ? linkUrl.trim() : '',
                linkLabel: hasLink ? linkLabel.trim() : '',
                dismissible: closing !== 'never',
                reappearsDaily: closing === 'daily',
                showToVisitors: visibility !== 'hidden' && showToVisitors,
                color,
                startsAt: startsAt.toUTC().toISO() ?? '',
                endsAt: endsAt.toUTC().toISO() ?? '',
            };
            const resp = id ? await updateBanner({ id, ...fields }) : await createBanner(fields);
            onSaved(resp.data);
        } catch {
            setError(t('saveError'));
            setSaving(false);
        }
    };

    return (
        <Dialog open onClose={saving ? undefined : onClose} fullWidth maxWidth='sm'>
            <DialogTitle>{id ? t('title') : t('newTitle')}</DialogTitle>
            <DialogContent>
                <Stack spacing={2.5} sx={{ pt: 1 }}>
                    <BannerStrip
                        data-testid='banner-preview'
                        corners='all'
                        banner={{
                            message: message.trim() || t('messagePlaceholder'),
                            code: hasCode ? code.trim() : '',
                            linkUrl: hasLink ? linkUrl.trim() || '#' : '',
                            linkLabel: linkLabel.trim() || t('linkLabelPlaceholder'),
                            color,
                        }}
                    />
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
                                {BANNER_PAID_TIERS.map((tier) => (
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
                    {visibility !== 'hidden' && (
                        <Stack sx={{ mt: '8px !important' }}>
                            <FormControlLabel
                                label={t('showToVisitors')}
                                control={
                                    <Switch
                                        checked={showToVisitors}
                                        onChange={(e) => setShowToVisitors(e.target.checked)}
                                    />
                                }
                            />
                            <FormHelperText sx={{ mt: 0 }}>
                                {t('showToVisitorsHelp')}
                            </FormHelperText>
                        </Stack>
                    )}
                    <TextField
                        label={t('message')}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        helperText={t('messageHelp')}
                        placeholder={t('messagePlaceholder')}
                        slotProps={{ htmlInput: { maxLength: BANNER_MESSAGE_MAX } }}
                        fullWidth
                    />
                    <Stack spacing={0.5}>
                        <FormLabel>{t('color')}</FormLabel>
                        <ToggleButtonGroup
                            exclusive
                            size='small'
                            value={color}
                            onChange={(_, value: BannerColor | null) => value && setColor(value)}
                        >
                            {BANNER_COLORS.map((c) => (
                                <ToggleButton key={c} value={c} aria-label={tColors(c)}>
                                    <Stack
                                        direction='row'
                                        spacing={1}
                                        sx={{ alignItems: 'center' }}
                                    >
                                        <Stack
                                            component='span'
                                            sx={{
                                                width: 16,
                                                height: 16,
                                                borderRadius: '50%',
                                                bgcolor: BANNER_PALETTE[c].bg,
                                            }}
                                        />
                                        <span>{tColors(c)}</span>
                                    </Stack>
                                </ToggleButton>
                            ))}
                        </ToggleButtonGroup>
                        <FormHelperText>{t('colorHelp')}</FormHelperText>
                    </Stack>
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
                                slotProps={{ htmlInput: { maxLength: BANNER_CODE_MAX } }}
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
                                        htmlInput: { maxLength: BANNER_LINK_LABEL_MAX },
                                    }}
                                    sx={{ flex: 1 }}
                                />
                            </Stack>
                        )}
                    </Stack>
                    <TextField
                        select
                        label={t('closing')}
                        value={closing}
                        onChange={(e) => setClosing(e.target.value as Closing)}
                        fullWidth
                    >
                        {CLOSINGS.map((c) => (
                            <MenuItem key={c} value={c}>
                                {t(`closings.${c}`)}
                            </MenuItem>
                        ))}
                    </TextField>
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
