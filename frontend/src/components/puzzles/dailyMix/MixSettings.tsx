import { Settings } from '@mui/icons-material';
import { FormControlLabel, IconButton, Popover, Switch } from '@mui/material';
import { useState } from 'react';
import { useSoundSetting } from './mixSounds';

/** An icon that opens the settings. */
export function MixSettings() {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const [sounds, setSounds] = useSoundSetting();
    return (
        <>
            <IconButton
                aria-label='Settings'
                aria-haspopup='dialog'
                onClick={(e) => setAnchor(e.currentTarget)}
            >
                <Settings />
            </IconButton>
            <Popover
                open={Boolean(anchor)}
                anchorEl={anchor}
                onClose={() => setAnchor(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            >
                <FormControlLabel
                    label='Sounds'
                    labelPlacement='start'
                    control={
                        <Switch checked={sounds} onChange={(_, checked) => setSounds(checked)} />
                    }
                    sx={{ mx: 2, my: 1, gap: 2 }}
                />
            </Popover>
        </>
    );
}
