import { Link, Typography } from '@mui/material';

/** Text as it was typed, with its web addresses as links. */
export function LinkedText({ text }: { text: string }) {
    // A full stop or bracket after an address is not part of it.
    const parts = text.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]'])/);
    return (
        <Typography variant='body2' sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
            {parts.map((part, i) =>
                // The split puts the addresses at the odd places.
                i % 2 === 1 ? (
                    <Link key={i} href={part} target='_blank' rel='noopener noreferrer'>
                        {part}
                    </Link>
                ) : (
                    part
                ),
            )}
        </Typography>
    );
}
