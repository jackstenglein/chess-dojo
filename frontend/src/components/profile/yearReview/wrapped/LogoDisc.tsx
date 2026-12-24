import { ChessDojoIcon } from '@/style/ChessDojoIcon';
import { Box } from '@mui/material';
import { DOJO } from './tokens';

/** The mark in ink on the orange disc, as wide as its box. */
export function LogoDisc() {
    return (
        <Box
            aria-hidden
            sx={{
                containerType: 'inline-size',
                display: 'grid',
                placeItems: 'center',
                width: '100%',
                aspectRatio: '1',
                borderRadius: '50%',
                bgcolor: DOJO.orange,
                color: DOJO.onOrange,
            }}
        >
            <ChessDojoIcon sx={{ fontSize: '58cqw' }} />
        </Box>
    );
}
