'use client';

import { Link } from '@/components/navigation/Link';
import CloseIcon from '@mui/icons-material/Close';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import {
    Box,
    Drawer,
    IconButton,
    ListItemIcon,
    MenuItem,
    Stack,
    Tooltip,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { DojoAiChat } from './DojoAiChat';

/**
 * Renders the navbar icon button that opens the DojoAI slide-over assistant drawer.
 */
export function DojoAiDrawerButton() {
    const t = useTranslations('navbar');
    const tChat = useTranslations('help.chat');
    const [open, setOpen] = useState(false);

    return (
        <>
            <Tooltip title={t('dojoAi')}>
                <IconButton
                    data-testid='dojo-ai-button'
                    sx={{ color: 'white' }}
                    onClick={() => setOpen(true)}
                    aria-label={t('dojoAi')}
                >
                    <SmartToyIcon />
                </IconButton>
            </Tooltip>
            <Drawer
                anchor='right'
                open={open}
                onClose={() => setOpen(false)}
                sx={{ zIndex: 1400 }}
                slotProps={{
                    paper: {
                        sx: {
                            width: { xs: '100%', sm: 440 },
                            display: 'flex',
                            flexDirection: 'column',
                        },
                    },
                }}
            >
                <Stack
                    direction='row'
                    sx={{
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        px: 2,
                        py: 1.5,
                        borderBottom: 1,
                        borderColor: 'divider',
                    }}
                >
                    <Stack direction='row' sx={{ alignItems: 'center', gap: 1 }}>
                        <SmartToyIcon color='primary' />
                        <Typography variant='h6'>{t('dojoAi')}</Typography>
                    </Stack>
                    <Box>
                        <Tooltip title={tChat('openFullPage')}>
                            <IconButton
                                component={Link}
                                href='/help/chat'
                                onClick={() => setOpen(false)}
                                size='small'
                                aria-label={tChat('openFullPage')}
                            >
                                <OpenInNewIcon fontSize='small' />
                            </IconButton>
                        </Tooltip>
                        <IconButton onClick={() => setOpen(false)} size='small' aria-label='Close'>
                            <CloseIcon fontSize='small' />
                        </IconButton>
                    </Box>
                </Stack>
                <DojoAiChat compact />
            </Drawer>
        </>
    );
}

/**
 * Renders the DojoAI entry in the narrow-screen navbar overflow menu.
 * @param onClick Optional callback to close the parent menu on navigation.
 */
export function DojoAiMenuItem({ onClick }: { onClick?: () => void }) {
    const t = useTranslations('navbar');
    return (
        <MenuItem component={Link} href='/help/chat' onClick={onClick}>
            <ListItemIcon>
                <SmartToyIcon />
            </ListItemIcon>
            <Typography sx={{ textAlign: 'center' }}>{t('dojoAi')}</Typography>
        </MenuItem>
    );
}
