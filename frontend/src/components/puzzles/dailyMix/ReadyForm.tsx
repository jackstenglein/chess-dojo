import { DailyMixLevel } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { Box, Button, Stack, TextField } from '@mui/material';
import { useState } from 'react';
import { getGuestName, setGuestName } from './guestSets';
import { LevelTile } from './LevelTile';
import { BOOK, paintSx } from './oldWorld';

/** Asks someone who is not signed in for their name. The set, and its clock, start after it. */
export function ReadyForm({ level, onReady }: { level: DailyMixLevel; onReady: () => void }) {
    const [name, setName] = useState(getGuestName);
    // On an iPhone, the keyboard does not open for a field that is focused before it is tapped.
    const [canFocus] = useState(() => window.matchMedia('(pointer: fine)').matches);
    return (
        <Stack
            component='form'
            onSubmit={(e) => {
                e.preventDefault();
                if (!name.trim()) return;
                setGuestName(name.trim());
                onReady();
            }}
            sx={{ width: 1, maxWidth: 340, mx: 'auto', gap: 2.5, alignItems: 'center' }}
        >
            <Box sx={{ width: 170 }}>
                <LevelTile level={level} dim={false} />
            </Box>
            <TextField
                fullWidth
                autoFocus={canFocus}
                label='Your name'
                autoComplete='given-name'
                value={name}
                onChange={(e) => setName(e.target.value)}
                slotProps={{ htmlInput: { maxLength: 40 } }}
            />
            <Button
                fullWidth
                type='submit'
                disabled={!name.trim()}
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
