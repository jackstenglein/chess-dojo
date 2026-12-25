import { Box, ButtonBase, Grid } from '@mui/material';
import type { ReactNode } from 'react';
import { BOOK_BOARD, BOOK_PICTURES, BookPictureName } from './bookPictures';
import { PAPER_PICTURES, PaperPictureName } from './paperPictures';

interface PuzzleTileProps {
    name: string;
    href: string;
    picture: BookPictureName | PaperPictureName;
    /** The tile's background. White text must be readable on it. */
    color: string;
    /** A short label in the corner, e.g. "Beta". */
    badge?: string;
}

/** The thin outline around a folded-paper picture. */
const INK = '#160b26';

/** Lays out square tiles: two across on phones, five on computers. */
export function PuzzleTiles({ children }: { children: ReactNode }) {
    return (
        <Grid container spacing={{ xs: 1.5, sm: 2 }} columns={{ xs: 2, sm: 3, md: 5 }}>
            {children}
        </Grid>
    );
}

/** A colored square with a picture that opens a puzzle trainer. */
export function PuzzleTile({ name, href, picture, color, badge }: PuzzleTileProps) {
    const paper =
        picture in PAPER_PICTURES ? PAPER_PICTURES[picture as PaperPictureName] : undefined;
    return (
        <Grid size={1}>
            <ButtonBase
                href={href}
                focusRipple
                sx={{
                    position: 'relative',
                    flexDirection: 'column',
                    width: 1,
                    aspectRatio: '1',
                    p: 1,
                    borderRadius: 5,
                    bgcolor: color,
                    color: 'common.white',
                    textAlign: 'center',
                    '&:hover': { filter: 'brightness(1.1)' },
                    '&:focus-visible': { outline: '3px solid white', outlineOffset: '2px' },
                }}
            >
                <Box
                    component='svg'
                    viewBox={paper?.viewBox ?? '12 6 196 196'}
                    aria-hidden
                    sx={{
                        height: '54%',
                        maxWidth: '82%',
                        overflow: 'visible',
                    }}
                >
                    {paper ? (
                        <>
                            <g fill={INK} stroke={INK} strokeWidth={7} strokeLinejoin='round'>
                                {paper.shapes}
                            </g>
                            {paper.shapes}
                        </>
                    ) : (
                        <>
                            {BOOK_BOARD}
                            {BOOK_PICTURES[picture as BookPictureName]}
                        </>
                    )}
                </Box>
                <Box
                    component='span'
                    sx={{
                        display: 'grid',
                        placeItems: 'center',
                        minHeight: '2.4em',
                        mt: 1.5,
                        maxWidth: '9em',
                        fontSize: { xs: '1rem', sm: '1.15rem' },
                        fontWeight: 600,
                        lineHeight: 1.2,
                        textWrap: 'balance',
                    }}
                >
                    {name}
                </Box>
                {badge && (
                    <Box
                        component='span'
                        sx={{
                            position: 'absolute',
                            top: 10,
                            left: 10,
                            px: { xs: 1.25, sm: 1.5 },
                            borderRadius: 5,
                            bgcolor: 'rgba(0, 0, 0, 0.35)',
                            fontSize: { xs: '0.875rem', sm: '1rem' },
                            fontWeight: 600,
                            lineHeight: 1.7,
                        }}
                    >
                        {badge}
                    </Box>
                )}
            </ButtonBase>
        </Grid>
    );
}
