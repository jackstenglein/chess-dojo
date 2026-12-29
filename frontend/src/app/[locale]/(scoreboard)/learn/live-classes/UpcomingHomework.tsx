import { RequestSnackbar, useRequest } from '@/api/Request';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    LiveClass,
    LiveClassHomeworkSummary,
} from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { Add, Upload } from '@mui/icons-material';
import {
    Box,
    Button,
    Card,
    CardContent,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    Stack,
    TextField,
    Typography,
} from '@mui/material';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { HomeworkButtons, uploadHomework, useCanUploadHomework } from './HomeworkButtons';
import { getNextClassDate } from './liveClassUtils';

/** Today in the member's time zone, as YYYY-MM-DD. */
function getToday(): string {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/**
 * Shows the homework for the next class, before there is a recording to put it on. Admins and
 * the class's coaches can add it.
 */
export function UpcomingHomework({
    liveClass,
    onUpsell,
}: {
    liveClass: LiveClass;
    onUpsell: (tier: SubscriptionTier) => void;
}) {
    const t = useTranslations('learn.liveClasses.upcomingHomework');
    const format = useFormatter();
    const canUpload = useCanUploadHomework(liveClass);
    /** The homework added since the page was opened. */
    const [added, setAdded] = useState<LiveClassHomeworkSummary[]>([]);
    const [adding, setAdding] = useState(false);

    const byDate = new Map(
        [...(liveClass.upcomingHomework ?? []), ...added].map((h) => [h.date, h.name]),
    );
    const homework = [...byDate].sort(([a], [b]) => a.localeCompare(b));
    if (homework.length === 0 && !canUpload) {
        return null;
    }

    return (
        <Box sx={{ mb: 4 }} data-testid='upcoming-homework'>
            <Stack
                direction='row'
                sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 2, mb: 1 }}
            >
                <Typography variant='h6' component='h2'>
                    {t('title')}
                </Typography>
                {canUpload && (
                    <Button startIcon={<Add />} onClick={() => setAdding(true)}>
                        {t('add')}
                    </Button>
                )}
            </Stack>

            {homework.length === 0 && (
                <Typography sx={{ color: 'text.secondary' }}>{t('none')}</Typography>
            )}
            <Stack spacing={2}>
                {homework.map(([date, name]) => (
                    <Card
                        key={date}
                        variant='outlined'
                        sx={{
                            display: 'flex',
                            flexDirection: { xs: 'column', sm: 'row' },
                            justifyContent: 'space-between',
                            borderColor: 'primary.main',
                            py: { sm: 2 },
                        }}
                    >
                        <CardContent>
                            <Typography variant='h6' component='h3'>
                                {name}
                            </Typography>
                            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                                {t('forClass', {
                                    date: format.dateTime(new Date(date), {
                                        weekday: 'long',
                                        month: 'long',
                                        day: 'numeric',
                                        timeZone: 'UTC',
                                    }),
                                })}
                            </Typography>
                        </CardContent>
                        <HomeworkButtons
                            liveClass={liveClass}
                            date={date}
                            homeworkName={name}
                            onUpsell={onUpsell}
                        />
                    </Card>
                ))}
            </Stack>

            {adding && (
                <AddHomeworkDialog
                    liveClass={liveClass}
                    onClose={() => setAdding(false)}
                    onAdded={(h) => setAdded((prev) => [...prev, h])}
                />
            )}
        </Box>
    );
}

function AddHomeworkDialog({
    liveClass,
    onClose,
    onAdded,
}: {
    liveClass: LiveClass;
    onClose: () => void;
    onAdded: (homework: LiveClassHomeworkSummary) => void;
}) {
    const t = useTranslations('learn.liveClasses.upcomingHomework');
    const request = useRequest<string>();
    const [today] = useState(getToday);
    const [date, setDate] = useState(() => getNextClassDate(liveClass, today));
    const [file, setFile] = useState<File>();

    const onSave = async () => {
        if (!file) {
            return;
        }
        request.onStart();
        try {
            const { name } = await uploadHomework(liveClass.id, date, file);
            onAdded({ name, date });
            request.onSuccess();
            onClose();
        } catch (err) {
            request.onFailure(err);
        }
    };

    return (
        <Dialog open onClose={request.isLoading() ? undefined : onClose} fullWidth maxWidth='xs'>
            <RequestSnackbar request={request} />
            <DialogTitle>{t('add')}</DialogTitle>
            <DialogContent>
                <DialogContentText sx={{ mb: 2 }}>{t('description')}</DialogContentText>
                <Stack spacing={2}>
                    <TextField
                        type='date'
                        label={t('classDate')}
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: today } }}
                    />
                    <Button component='label' variant='outlined' startIcon={<Upload />}>
                        {file?.name ?? t('choosePgn')}
                        <input
                            type='file'
                            accept='.pgn'
                            hidden
                            onChange={(e) => setFile(e.target.files?.[0] ?? file)}
                        />
                    </Button>
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} disabled={request.isLoading()}>
                    {t('cancel')}
                </Button>
                <Button
                    onClick={onSave}
                    disabled={!file || !(date >= today)}
                    loading={request.isLoading()}
                >
                    {t('save')}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
