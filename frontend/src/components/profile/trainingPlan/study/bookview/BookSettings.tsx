import { CloseFullscreen, Fullscreen, SettingsOutlined } from '@mui/icons-material';
import { Button, Divider, IconButton, Popover, Slider, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { ReactNode, useId, useState } from 'react';
import { footerButtonSx } from '../ReaderTextSettings';
import { bookTypography, TypographyControls, type BookTextSettings } from '../ReaderTypography';
import type { useBookWidth } from './BookWidth';

export function BookSettings({
    settings,
    size,
    change,
    width,
    screen,
    toggle,
    container,
    error,
    editButton,
}: {
    settings: BookTextSettings;
    size: number;
    change: (settings: BookTextSettings) => void;
    width: ReturnType<typeof useBookWidth>;
    screen: boolean;
    toggle: () => void;
    container: () => HTMLElement | null;
    error: string | null;
    /** Shown between the full screen and settings buttons. */
    editButton?: ReactNode;
}) {
    const t = useTranslations('study.bookView');
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const titleId = useId();
    const action = t(screen ? 'exitScreen' : 'screen');
    const widthLabelId = useId();
    return (
        <>
            <IconButton
                size='small'
                sx={footerButtonSx}
                title={action}
                aria-label={action}
                aria-pressed={screen}
                onClick={toggle}
            >
                {screen ? <CloseFullscreen fontSize='small' /> : <Fullscreen fontSize='small' />}
            </IconButton>
            {editButton}
            <IconButton
                size='small'
                sx={footerButtonSx}
                title={t('settings')}
                aria-label={t('settings')}
                aria-haspopup='dialog'
                aria-expanded={Boolean(anchor)}
                onClick={(e) => setAnchor(e.currentTarget)}
            >
                <SettingsOutlined fontSize='small' />
            </IconButton>
            <Popover
                open={Boolean(anchor)}
                anchorEl={anchor}
                container={container}
                onKeyDown={(event) => {
                    // Escape dismisses this popover before the enclosing Focus dialog.
                    if (event.key === 'Escape') event.preventDefault();
                }}
                onClose={() => setAnchor(null)}
                anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
                transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                slotProps={{
                    paper: {
                        role: 'dialog',
                        'aria-labelledby': titleId,
                        sx: {
                            mb: 1,
                            transform: 'translateY(-6px)',
                            width: 320,
                            p: 2,
                            border: 1,
                            borderColor: 'divider',
                        },
                    },
                }}
            >
                <Stack spacing={1.5}>
                    <Stack
                        direction='row'
                        sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                    >
                        <Typography id={titleId} variant='subtitle1' sx={{ fontWeight: 600 }}>
                            {t('settings')}
                        </Typography>
                        <Button
                            size='small'
                            onClick={() => {
                                change({});
                                width.reset();
                            }}
                        >
                            {t('reset')}
                        </Button>
                    </Stack>
                    <TypographyControls
                        typography={bookTypography(settings)}
                        onChange={(typography) => change({ ...settings, ...typography })}
                        size={size}
                        onSizeChange={(size) => change({ ...settings, size })}
                    />
                    <Stack>
                        <Stack
                            direction='row'
                            sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}
                        >
                            <Typography id={widthLabelId} variant='subtitle2'>
                                {t('textWidth')}
                            </Typography>
                            <Typography
                                component='output'
                                variant='body2'
                                sx={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                                {width.position}
                            </Typography>
                        </Stack>
                        <Slider
                            min={0}
                            max={100}
                            step={1}
                            value={width.position}
                            aria-labelledby={widthLabelId}
                            onChange={(_, position) => width.change(position)}
                            sx={{ mx: 1, width: 'calc(100% - 16px)' }}
                        />
                    </Stack>
                    <Divider />
                    <Button
                        size='small'
                        variant='outlined'
                        startIcon={screen ? <CloseFullscreen /> : <Fullscreen />}
                        onClick={() => {
                            setAnchor(null);
                            toggle();
                        }}
                    >
                        {action}
                    </Button>
                </Stack>
            </Popover>
            {error && (
                <Typography
                    role='alert'
                    variant='caption'
                    color='error'
                    sx={{ alignSelf: 'center' }}
                >
                    {error}
                </Typography>
            )}
        </>
    );
}
