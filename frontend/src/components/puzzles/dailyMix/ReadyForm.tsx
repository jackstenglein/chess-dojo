import { DailyMixLevel } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { Box, Button, Stack, TextField } from '@mui/material';
import { useState } from 'react';
import { LevelTile } from './LevelTile';
import { BOOK, paintSx } from './oldWorld';
import { useGuestName } from './useGuestName';

/** Asks someone who is not signed in for a name for the leaderboard. The set, and its clock, start after it. */
export function ReadyForm({ level, onReady }: { level: DailyMixLevel; onReady: () => void }) {
    const { field, onSubmit, blank } = useGuestName(onReady);
    // On an iPhone, the keyboard does not open for a field that is focused before it is tapped.
    const [canFocus] = useState(() => window.matchMedia('(pointer: fine)').matches);
    return (
        <Stack
            component='form'
            onSubmit={onSubmit}
            sx={{ width: 1, maxWidth: 340, mx: 'auto', gap: 2.5, alignItems: 'center' }}
        >
            <Box sx={{ width: 170 }}>
                <LevelTile level={level} dim={false} />
            </Box>
            <TextField autoFocus={canFocus} {...field} />
            <Button
                fullWidth
                type='submit'
                disabled={blank}
                sx={{
                    ...paintSx(level),
                    minHeight: 52,
                    fontFamily: BOOK,
                    fontWeight: 700,
                    fontSize: 21,
                    textTransform: 'none',
                    '&:hover': { filter: 'brightness(1.15)' },
                    '&.Mui-disabled': { color: 'inherit', opacity: 0.5 },
                }}
            >
                I’m ready
            </Button>
        </Stack>
    );
}
