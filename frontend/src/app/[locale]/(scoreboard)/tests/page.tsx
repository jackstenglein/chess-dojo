import { GREEN_PUZZLE_PIECE } from '@/components/exams/paperPictures';
import { PuzzleTile, PuzzleTiles } from '@/components/exams/PuzzleTile';
import { PuzzleBaseCard } from '@/components/puzzles/base/PuzzleBaseCard';
import { Box, Container, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';

/**
 * Renders a simple landing page that directs users to the different types of exams
 * (tactics, polgar, endgame, etc) and drills.
 */
export default function ExamLandingPage() {
    const t = useTranslations('exams.landing');
    return (
        <Container maxWidth='lg' sx={{ py: 5 }}>
            <Stack direction='row' spacing={1.5} sx={{ alignItems: 'center', mb: 1.5 }}>
                <Box
                    component='svg'
                    viewBox={GREEN_PUZZLE_PIECE.viewBox}
                    aria-hidden
                    sx={{ width: 72, height: 72 }}
                >
                    {GREEN_PUZZLE_PIECE.shapes}
                </Box>
                <Typography variant='h5' sx={{ fontWeight: 600 }}>
                    {t('tacticsTrainers')}
                </Typography>
            </Stack>
            <PuzzleTiles>
                <PuzzleTile
                    name={t('puzzleRush')}
                    href='/puzzles/rush'
                    picture='rush'
                    color='#c2410c'
                    badge={t('beta')}
                />
                <PuzzleTile
                    name={t('tacticsForger')}
                    href='/tactics-forger'
                    picture='forger'
                    color='#4a566b'
                    badge={t('beta')}
                />
                <PuzzleTile
                    name={t('checkmatePuzzles')}
                    href='/puzzles/checkmate'
                    picture='cagedKing'
                    color='#a82a35'
                />
                <PuzzleTile
                    name={t('tacticsTests')}
                    href='/tests/tactics'
                    picture='queen'
                    color='#2458b8'
                />
                <PuzzleTile
                    name={t('endgameTests')}
                    href='/tests/endgame'
                    picture='king'
                    color='#0f766e'
                />
                <PuzzleBaseCard />
            </PuzzleTiles>

            <Stack direction='row' spacing={1.5} sx={{ alignItems: 'center', mt: 4, mb: 1.5 }}>
                <Box
                    component='img'
                    src='/static/dojo-drills/pawn.png'
                    alt=''
                    sx={{ width: 64, height: 64 }}
                />
                <Typography variant='h5' sx={{ fontWeight: 600 }}>
                    {t('drills')}
                </Typography>
            </Stack>
            <PuzzleTiles>
                <PuzzleTile
                    name='Blindfold Puzzles'
                    href='/dojo-drills?drill=puzzles'
                    picture='blindfoldKnight'
                    color='#7a3fc4'
                    badge={t('beta')}
                />
                <PuzzleTile
                    name='Opponent’s Resource'
                    href='/dojo-drills?drill=resource'
                    picture='slippingKing'
                    color='#1f7a4d'
                    badge={t('beta')}
                />
                <PuzzleTile
                    name={t('squareColorDrill')}
                    href='/puzzles/square-colors'
                    picture='mysterySquare'
                    color='#ad2c7a'
                />
                <PuzzleTile
                    name='Mate in One Trainer'
                    href='/puzzles/mate-in-one'
                    picture='target'
                    color='#946100'
                />
            </PuzzleTiles>
        </Container>
    );
}
