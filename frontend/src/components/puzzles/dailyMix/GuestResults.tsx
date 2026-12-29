import { Button, Stack, TextField } from '@mui/material';
import { useEffect, useState } from 'react';
import { hasListableName, listGuestResults, unlistedGuestSets } from './guestSets';
import { BOOK, paintSx } from './oldWorld';
import { useGuestName } from './useGuestName';

/**
 * Puts the finished sets of someone who is not signed in on the leaderboard, if they are not on it
 * yet. Only asks for a name if there is none.
 * @param onListed Called once they are on it.
 */
export function GuestResults({ onListed }: { onListed: () => void }) {
    const [unlisted] = useState(() => unlistedGuestSets().length > 0);
    const [named, setNamed] = useState(hasListableName);
    const { field, onSubmit, blank } = useGuestName(() => setNamed(true));

    useEffect(() => {
        if (unlisted && named) void listGuestResults().then(onListed);
    }, [unlisted, named, onListed]);

    if (!unlisted || named) return null;
    return (
        <Stack
            component='form'
            direction='row'
            onSubmit={onSubmit}
            sx={{ gap: 1, mt: 1, alignItems: 'flex-start' }}
        >
            <TextField size='small' {...field} />
            <Button
                type='submit'
                disabled={blank}
                sx={{
                    ...paintSx('hard'),
                    flexShrink: 0,
                    height: 40,
                    px: 2.5,
                    fontFamily: BOOK,
                    fontWeight: 700,
                    fontSize: 18,
                    textTransform: 'none',
                    '&:hover': { filter: 'brightness(1.15)' },
                    '&.Mui-disabled': { color: 'inherit', opacity: 0.5 },
                }}
            >
                Add me
            </Button>
        </Stack>
    );
}
