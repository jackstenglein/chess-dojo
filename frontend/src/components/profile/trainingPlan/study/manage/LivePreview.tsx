import { OpenInFull, VisibilityOutlined } from '@mui/icons-material';
import {
    Box,
    Button,
    Card,
    Dialog,
    Stack,
    Typography,
    useMediaQuery,
    useTheme,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { PreviewBar } from './PreviewBar';

export interface PreviewControls {
    expanded: boolean;
    onExpand: (expanded: boolean) => void;
}

export function LivePreview({
    children,
    preview,
    wide,
    expanded,
    onExpand,
}: PreviewControls & { children: ReactNode; preview: ReactNode; wide?: boolean }) {
    const t = useTranslations('study.manage');
    const id = useId();
    const narrow = useMediaQuery(useTheme().breakpoints.down(wide ? 'lg' : 'md'));
    const exit = () => onExpand(false);
    return (
        <Box
            sx={{
                display: 'grid',
                gridTemplateColumns: narrow
                    ? 'minmax(0, 1fr)'
                    : wide
                      ? 'minmax(0, 1fr) clamp(330px, 26vw, 398px)'
                      : 'minmax(0, 5fr) minmax(0, 4fr)',
                gap: { xs: 1.5, md: 3 },
                alignItems: 'start',
            }}
        >
            <Box sx={{ minWidth: 0 }}>{children}</Box>
            <Box
                component='section'
                aria-labelledby={id}
                sx={{
                    position: 'sticky',
                    top: 'calc(var(--manage-tools-top, 127px) + 12px)',
                    minWidth: 0,
                    overflowWrap: 'anywhere',
                    ...(narrow && { gridRow: 1, position: 'static' }),
                    ...(wide && !narrow && { pt: 2.5 }),
                }}
            >
                <Stack
                    direction='row'
                    sx={{
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1,
                        mb: narrow ? 0 : 1.25,
                    }}
                >
                    <Stack
                        direction='row'
                        sx={{ alignItems: 'center', gap: 1, color: 'primary.main' }}
                    >
                        <VisibilityOutlined fontSize='small' />
                        <Typography component='h2' variant='subtitle2' id={id}>
                            {t('livePreview')}
                        </Typography>
                    </Stack>
                    <Button
                        size='small'
                        variant={narrow ? 'outlined' : 'text'}
                        startIcon={<OpenInFull />}
                        onClick={() => onExpand(true)}
                        sx={{ textTransform: 'none' }}
                    >
                        {t('expandPreview')}
                    </Button>
                </Stack>
                {!narrow && (
                    <Card
                        variant='outlined'
                        sx={{
                            p: { xs: 2, lg: 2.5 },
                            borderRadius: 3,
                            boxShadow: 'none',
                            overflowY: 'auto',
                            maxHeight: 'calc(100dvh - var(--manage-tools-top, 127px) - 100px)',
                        }}
                    >
                        {preview}
                    </Card>
                )}
            </Box>
            {expanded && (
                <Dialog
                    open
                    fullScreen
                    onClose={exit}
                    slotProps={{
                        paper: {
                            'aria-label': t('previewMode'),
                            sx: { bgcolor: 'background.default', backgroundImage: 'none' },
                        },
                    }}
                >
                    <Box sx={{ position: 'sticky', top: 0, zIndex: 1 }}>
                        <PreviewBar onExit={exit} />
                    </Box>
                    <Box
                        sx={{
                            width: 1,
                            maxWidth: 1040,
                            mx: 'auto',
                            py: { xs: 2, md: 5 },
                            px: { xs: 1.5, md: 4 },
                            overflowWrap: 'anywhere',
                        }}
                    >
                        <Card
                            variant='outlined'
                            sx={{ p: { xs: 2, md: 4 }, borderRadius: 3, boxShadow: 'none' }}
                        >
                            {preview}
                        </Card>
                    </Box>
                </Dialog>
            )}
        </Box>
    );
}
