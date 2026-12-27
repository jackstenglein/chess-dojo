import { Settings, VolumeOff, VolumeUp } from '@mui/icons-material';
import { Box, ClickAwayListener, IconButton, Stack, Switch } from '@mui/material';
import { ReactNode, useId, useState } from 'react';
import { useSoundSetting } from './mixSounds';
import { BOOK, GOLD } from './oldWorld';

/**
 * The top bar of a set, with an icon that opens the settings. They open in the bar itself, so that
 * they never cover the board.
 * @param children What the bar shows. On phones it makes room for the settings.
 */
export function MixSettings({ children }: { children: ReactNode }) {
    const id = useId();
    const [open, setOpen] = useState(false);
    const [sounds, setSounds] = useSoundSetting();
    const SoundIcon = sounds ? VolumeUp : VolumeOff;
    return (
        <ClickAwayListener onClickAway={() => setOpen(false)}>
            <Stack
                direction='row'
                sx={{ flexGrow: 1, minWidth: 0, alignItems: 'center', gap: 1 }}
                onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
            >
                <Box
                    sx={{
                        flexGrow: 1,
                        minWidth: 0,
                        display: { xs: open ? 'none' : 'block', sm: 'block' },
                    }}
                >
                    {children}
                </Box>
                {open && (
                    <Stack
                        id={id}
                        component='label'
                        direction='row'
                        sx={{
                            ml: 'auto',
                            height: 40,
                            pl: 1.5,
                            pr: 0.5,
                            alignItems: 'center',
                            gap: 1,
                            cursor: 'pointer',
                            border: `1px solid ${GOLD}`,
                            borderRadius: '20px',
                            fontFamily: BOOK,
                            fontSize: 19,
                            fontWeight: 500,
                            animation: 'mix-settings 0.18s ease-out',
                            '@keyframes mix-settings': {
                                from: { opacity: 0, transform: 'translateX(12px)' },
                            },
                            '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
                        }}
                    >
                        <SoundIcon sx={{ fontSize: 20, color: sounds ? GOLD : 'text.secondary' }} />
                        Sounds
                        <Switch
                            checked={sounds}
                            onChange={(_, checked) => setSounds(checked)}
                            sx={{
                                '& .MuiSwitch-switchBase.Mui-checked': { color: GOLD },
                                '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                                    bgcolor: GOLD,
                                },
                            }}
                        />
                    </Stack>
                )}
                <IconButton
                    aria-label='Settings'
                    aria-expanded={open}
                    aria-controls={open ? id : undefined}
                    onClick={() => setOpen(!open)}
                    sx={{
                        color: open ? GOLD : 'text.secondary',
                        '& svg': {
                            transition: 'transform 0.25s',
                            transform: open ? 'rotate(60deg)' : 'none',
                        },
                    }}
                >
                    <Settings />
                </IconButton>
            </Stack>
        </ClickAwayListener>
    );
}
