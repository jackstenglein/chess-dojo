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
    Stack,
    Switch,
    Typography,
} from '@mui/material';
import { useLocalStorage } from 'usehooks-ts';

export const DRILL_PAUSE_AFTER_KEY = 'openingsDrill.pauseAfterEach';

const BOARD_SETTINGS = {
    [ViewerSetting.BoardStyle]: true,
    [ViewerSetting.PieceStyle]: true,
};

interface DrillSettingsProps {
    pauseAfterEach: boolean;
    onPauseAfterEachChange: (value: boolean) => void;
}

/**
 * Collapsible Settings matching Tactics Forger: board/piece theme (shared
 * ViewerSettings keys), piece sounds, and pause-after-each-position.
 */
export default function DrillSettings({
    pauseAfterEach,
    onPauseAfterEachChange,
}: DrillSettingsProps) {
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
                    <FormControlLabel
                        control={
                            <Switch
                                checked={pauseAfterEach}
                                onChange={(e) => onPauseAfterEachChange(e.target.checked)}
                            />
                        }
                        label='Pause after each position'
                    />
                </Stack>
            </AccordionDetails>
        </Accordion>
    );
}
