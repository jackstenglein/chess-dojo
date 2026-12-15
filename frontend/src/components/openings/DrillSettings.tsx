'use client';

import ViewerSettings, {
    PieceSounds,
    ViewerSetting,
} from '@/board/pgn/boardTools/underboard/settings/ViewerSettings';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import SettingsIcon from '@mui/icons-material/Settings';
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    FormControlLabel,
    MenuItem,
    Stack,
    Switch,
    TextField,
    Typography,
} from '@mui/material';
import { useEffect } from 'react';
import { useLocalStorage } from 'usehooks-ts';
import {
    DRILL_PAUSE_AFTER_KEY,
    DRILL_PAUSE_MODE_DEFAULT,
    DRILL_PAUSE_MODE_OPTIONS,
    type DrillPauseMode,
    migrateDrillPauseMode,
} from './drillPause';

export { DRILL_PAUSE_AFTER_KEY, type DrillPauseMode } from './drillPause';

const BOARD_SETTINGS = {
    [ViewerSetting.BoardStyle]: true,
    [ViewerSetting.PieceStyle]: true,
};

interface DrillSettingsProps {
    pauseMode: DrillPauseMode;
    onPauseModeChange: (value: DrillPauseMode) => void;
}

/**
 * Collapsible Settings: board/piece theme, sounds, and Pause After Solving mode.
 */
export default function DrillSettings({ pauseMode, onPauseModeChange }: DrillSettingsProps) {
    const [sounds, setSounds] = useLocalStorage<boolean>(PieceSounds.key, PieceSounds.default);

    return (
        <Accordion
            disableGutters
            elevation={0}
            sx={{
                bgcolor: 'action.hover',
                borderRadius: 2,
                '&:before': { display: 'none' },
                overflow: 'hidden',
            }}
        >
            <AccordionSummary
                expandIcon={<ExpandMoreIcon />}
                sx={{
                    px: 2,
                    minHeight: 48,
                    '& .MuiAccordionSummary-content': {
                        alignItems: 'center',
                        gap: 1,
                        my: 1,
                    },
                }}
            >
                <SettingsIcon fontSize='small' color='action' />
                <Typography fontWeight={600}>Settings</Typography>
            </AccordionSummary>
            <AccordionDetails sx={{ px: 2, pb: 2, pt: 0 }}>
                <Stack spacing={2}>
                    <ViewerSettings compact enabledSettings={BOARD_SETTINGS} />
                    <FormControlLabel
                        control={
                            <Switch
                                checked={sounds}
                                onChange={(e) => setSounds(e.target.checked)}
                            />
                        }
                        label='Sounds'
                    />
                    <TextField
                        select
                        size='small'
                        fullWidth
                        label='Pause After Solving'
                        value={pauseMode}
                        onChange={(e) => onPauseModeChange(e.target.value as DrillPauseMode)}
                    >
                        {DRILL_PAUSE_MODE_OPTIONS.map((opt) => (
                            <MenuItem key={opt.value} value={opt.value}>
                                {opt.label}
                            </MenuItem>
                        ))}
                    </TextField>
                </Stack>
            </AccordionDetails>
        </Accordion>
    );
}

/**
 * Reads/writes pause mode, migrating the legacy boolean toggle in place.
 */
export function useDrillPauseMode(): [DrillPauseMode, (mode: DrillPauseMode) => void] {
    const [raw, setRaw] = useLocalStorage<boolean | DrillPauseMode>(
        DRILL_PAUSE_AFTER_KEY,
        DRILL_PAUSE_MODE_DEFAULT,
    );
    const mode = migrateDrillPauseMode(raw);

    useEffect(() => {
        if (typeof raw === 'boolean' || raw === 'true' || raw === 'false') {
            setRaw(migrateDrillPauseMode(raw));
        }
    }, [raw, setRaw]);

    return [mode, setRaw];
}
