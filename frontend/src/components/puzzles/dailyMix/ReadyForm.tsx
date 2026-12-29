import { DailyMixLevel } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import {
    VISITOR_NAME_LENGTH,
    visitorNameSchema,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMixName';
import { Box, Button, Stack, TextField } from '@mui/material';
import { useState } from 'react';
import { getGuestName, setGuestName } from './guestSets';
import { LevelTile } from './LevelTile';
import { BOOK, paintSx } from './oldWorld';

/** Asks someone who is not signed in for a name for the leaderboard. The set, and its clock, start after it. */
export function ReadyForm({ level, onReady }: { level: DailyMixLevel; onReady: () => void }) {
    const [name, setName] = useState(getGuestName);
    const [refused, setRefused] = useState(false);
    // On an iPhone, the keyboard does not open for a field that is focused before it is tapped.
    const [canFocus] = useState(() => window.matchMedia('(pointer: fine)').matches);
    return (
        <Stack
            component='form'
            onSubmit={(e) => {
                e.preventDefault();
                const result = visitorNameSchema.safeParse(name);
                setRefused(!result.success);
                if (!result.success) return;
                setGuestName(result.data);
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
                label='Name for the leaderboard'
                autoComplete='nickname'
                error={refused}
                helperText={refused && 'Please choose another name'}
                value={name}
                onChange={(e) => {
                    setName(e.target.value);
                    setRefused(false);
                }}
                slotProps={{ htmlInput: { maxLength: VISITOR_NAME_LENGTH } }}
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
