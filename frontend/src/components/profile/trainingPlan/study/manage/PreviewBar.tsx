'use client';

import { ArrowBack, Visibility } from '@mui/icons-material';
import { Button, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';

export function PreviewBar({ onExit }: { onExit: () => void }) {
    const t = useTranslations('study.manage');
    return (
        <Stack
            direction='row'
            sx={{
                width: 1,
                flexShrink: 0,
                alignItems: 'center',
                justifyContent: 'center',
                gap: { xs: 1.5, sm: 3 },
                px: { xs: 1, sm: 2 },
                py: 0.75,
                bgcolor: 'dojoOrange.main',
                color: 'common.black',
                boxShadow: 2,
            }}
        >
            <Stack direction='row' sx={{ gap: 1, alignItems: 'center', minWidth: 0 }}>
                <Visibility />
                <Typography
                    sx={{
                        fontSize: { xs: '0.875rem', sm: '1rem' },
                        fontWeight: 700,
                        lineHeight: 1.2,
                        overflowWrap: 'anywhere',
                    }}
                >
                    {t('previewMode')}
                </Typography>
            </Stack>
            <Button
                variant='contained'
                startIcon={<ArrowBack />}
                onClick={onExit}
                sx={{
                    bgcolor: 'grey.900',
                    color: 'common.white',
                    '&:hover': { bgcolor: 'common.black' },
                    textTransform: 'none',
                    minHeight: 44,
                    maxWidth: '60%',
                    px: { xs: 1.5, sm: 2.5 },
                    py: 0.5,
                    fontSize: { xs: '0.875rem', sm: '1rem' },
                    fontWeight: 700,
                    lineHeight: 1.2,
                    flexShrink: 0,
                }}
            >
                {t('exitPreview')}
            </Button>
        </Stack>
    );
}
