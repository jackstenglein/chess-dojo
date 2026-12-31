import { RequestSnackbar, useRequest } from '@/api/Request';
import { getTaskName } from '@/components/timer/TimerButton';
import { TimerContext } from '@/components/timer/TimerContext';
import { formatTime } from '@/database/requirement';
import { WarningAmberRounded } from '@mui/icons-material';
import { Badge, Button, IconButton, Popover, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { use, useCallback, useId, useState } from 'react';
import type { StudySessionState } from './useStudy';

export function StudyTimerNotice({
    session,
    container,
}: {
    session: StudySessionState;
    container: () => HTMLElement;
}) {
    const timer = use(TimerContext);
    const t = useTranslations('study.session');
    const tCommon = useTranslations('common');
    const request = useRequest();
    const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
    const id = useId();
    const { timerNoticeShown, onTimerNoticeShown } = session;
    const attach = useCallback(
        (button: HTMLButtonElement | null) => {
            if (button && !timerNoticeShown) {
                button.focus({ preventScroll: true });
                setAnchor(button);
                onTimerNoticeShown();
            }
        },
        [timerNoticeShown, onTimerNoticeShown],
    );

    const moved = session.timer.kind === 'handed-off';
    const minutes = Math.floor(timer.timerSeconds / 60);
    const held = timer.clock.kind === 'idle' ? '' : timer.clock.taskId;
    const name = timer.task?.id === held ? getTaskName(timer.task) : t('timerOtherUnknown');
    const title = t(moved ? 'timerMovedTitle' : 'timerOtherTitle');
    const description = moved
        ? t('timerMoved')
        : minutes > 0
          ? t('timerOther', { time: formatTime(minutes, tCommon), name })
          : t('timerOtherUnderMinute', { name });
    const onPrimary = () => {
        if (request.isLoading()) return;
        request.onStart();
        const result = moved ? session.takeOverTimer() : session.switchTimer();
        result.then(() => request.onSuccess(), request.onFailure);
    };

    return (
        <>
            <IconButton
                ref={attach}
                size='small'
                color='warning'
                title={title}
                aria-label={title}
                aria-haspopup='dialog'
                aria-expanded={Boolean(anchor)}
                aria-controls={anchor ? id : undefined}
                data-testid='study-timer-notice'
                onClick={(event) => setAnchor(event.currentTarget)}
                sx={{ border: 1, borderRadius: 1, width: 32, height: 32 }}
            >
                <Badge variant='dot' color='warning'>
                    <WarningAmberRounded fontSize='small' />
                </Badge>
            </IconButton>
            <Popover
                open={Boolean(anchor)}
                anchorEl={anchor}
                onClose={() => setAnchor(null)}
                onKeyDown={(event) => {
                    if (event.key === 'Escape') event.preventDefault();
                }}
                container={container}
                anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
                transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                slotProps={{
                    paper: {
                        role: 'dialog',
                        id,
                        'aria-labelledby': id + '-title',
                        'aria-describedby': id + '-description',
                        sx: {
                            width: 'max-content',
                            maxWidth: 'min(580px, calc(100vw - 32px))',
                            p: 1.5,
                            mt: -0.75,
                            border: 1,
                            borderColor: 'warning.main',
                        },
                    },
                }}
            >
                <Stack data-testid={moved ? 'study-timer-moved' : 'study-timer-other'} spacing={1}>
                    <Stack direction='row' sx={{ alignItems: 'center', gap: 0.75 }}>
                        <WarningAmberRounded color='warning' fontSize='small' />
                        <Typography variant='subtitle2' id={id + '-title'}>
                            {title}
                        </Typography>
                    </Stack>
                    <Typography variant='body2' id={id + '-description'}>
                        {description}
                    </Typography>
                    <Stack direction='row' sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        <Button
                            size='small'
                            variant='outlined'
                            color='warning'
                            disabled={request.isLoading()}
                            onClick={onPrimary}
                            data-testid={moved ? 'study-timer-take' : 'study-timer-switch'}
                        >
                            {t(
                                moved
                                    ? 'timerTakeOver'
                                    : minutes > 0
                                      ? 'timerSwitchLog'
                                      : 'timerSwitch',
                            )}
                        </Button>
                        {!moved && (
                            <Button
                                size='small'
                                color='inherit'
                                data-testid='study-timer-keep'
                                disabled={request.isLoading()}
                                onClick={() => setAnchor(null)}
                            >
                                {t('timerKeep', { name })}
                            </Button>
                        )}
                    </Stack>
                </Stack>
            </Popover>
            <RequestSnackbar request={request} />
        </>
    );
}
