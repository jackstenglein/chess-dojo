import { AuthStatus, useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import { Box, Button, Stack, Typography } from '@mui/material';
import { useState } from 'react';
import { Body, Condensed, MUTED, ORANGE } from '../../class/sections/shared';
import { TopGround } from '../../rush/sections/Hero';
import { bodyFontSx, Display, TOP_ACTION_ID } from '../../rush/sections/parts';
import { RushBoard } from '../../rush/sections/RushBoard';
import { CohortRow } from '../assessment/cohorts';
import { TestKind, TESTS } from '../assessment/model';
import { HERO } from '../content';
import { OverallCard, TestCards, TestResult, TESTS_ELEMENT_ID } from './TestCards';

/**
 * A tactical-theme puzzle from the test's pack (kVF6T, rated 705), after Black's
 * 22...Qg6. White wins the queen with the fork 23.Ne7+ Kh8 24.Nxg6+.
 */
/**
 * A puzzle to try in the hero, White to move: 1.Ne7+ Nxe7 2.Qd8+ Kf7 3.Qxe7+ Kg8
 * 4.Qf8#. (1...Kh8 2.Nxg6+ wins the queen instead.)
 */
const HERO_PUZZLE = {
    id: 'hero',
    fen: 'r1b3k1/6pp/p1n3q1/1pBNn3/1P6/8/P1P3PP/R2Q2K1 w - - 3 23',
    moves: ['d5e7', 'c6e7', 'd1d8', 'g8f7', 'd8e7', 'f7g8', 'e7f8'],
};

/** The top of the page: what the tests are, and a box to start or reopen each one. */
export function Hero({
    results,
    cohortRows,
    overallRows,
    onStart,
    onOpen,
    loadFailed,
}: {
    results: Partial<Record<TestKind, TestResult>>;
    cohortRows?: Partial<Record<TestKind, CohortRow[]>>;
    overallRows?: CohortRow[];
    onStart: (test: TestKind) => void;
    onOpen: (test: TestKind) => void;
    loadFailed: boolean;
}) {
    const anyDone = TESTS.some((test) => results[test]);
    return (
        <TopGround action={<SignUpButton />}>
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 21rem)' },
                    columnGap: 8,
                    rowGap: 4,
                    alignItems: 'center',
                    mt: { xs: 2, md: 3 },
                }}
            >
                <Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
                        <Condensed
                            sx={{
                                color: ORANGE,
                                fontSize: { xs: '1.35rem', md: '1.7rem' },
                                letterSpacing: '0.04em',
                                textTransform: 'uppercase',
                            }}
                        >
                            {HERO.eyebrow}
                        </Condensed>
                    </Box>
                    <Display>{HERO.headline}</Display>
                    <Body
                        sx={{
                            mt: 2,
                            color: 'common.white',
                            fontSize: { xs: '1.125rem', md: '1.2rem' },
                            maxWidth: '40rem',
                        }}
                    >
                        {HERO.sub}
                    </Body>
                    <Typography
                        sx={{
                            ...bodyFontSx,
                            mt: 2.5,
                            py: 1.25,
                            px: 2,
                            maxWidth: '36rem',
                            borderRadius: 2,
                            border: '1px solid rgba(247, 148, 31, 0.45)',
                            bgcolor: 'rgba(247, 148, 31, 0.08)',
                            fontSize: { xs: '1rem', md: '1.1rem' },
                        }}
                    >
                        {HERO.reward.before}
                        <strong>{HERO.reward.guide}</strong>
                        {HERO.reward.after}
                    </Typography>
                </Box>

                <Box sx={{ display: { xs: 'none', md: 'block' } }}>
                    <HeroPuzzle />
                </Box>
            </Box>

            <Box id={TESTS_ELEMENT_ID} sx={{ mt: { xs: 4, md: 3.5 }, scrollMarginTop: 16 }}>
                {anyDone && (
                    <Box sx={{ mb: 2 }}>
                        <OverallCard results={results} cohortRows={overallRows} />
                    </Box>
                )}
                <Box id={TOP_ACTION_ID}>
                    <TestCards
                        results={results}
                        cohortRows={cohortRows}
                        onStart={onStart}
                        onOpen={onOpen}
                    />
                </Box>
                <Typography
                    variant='body2'
                    sx={{ mt: 1.5, color: MUTED, textAlign: { xs: 'center', sm: 'left' } }}
                >
                    {HERO.microcopy}
                </Typography>
                {loadFailed && (
                    <Typography role='alert' sx={{ ...bodyFontSx, mt: 1.5, color: '#FF8A7A' }}>
                        The puzzles did not load. Check your connection and tap the button again.
                    </Typography>
                )}
            </Box>
        </TopGround>
    );
}

/** Sign up for visitors; members go straight to the site's puzzles (Learn > Puzzles). */
function SignUpButton() {
    const { status } = useAuth();
    const member = status === AuthStatus.Authenticated;
    return (
        <Button
            component={Link}
            href={member ? '/tests' : `/signup?redirectUri=${encodeURIComponent('/tactics')}`}
            variant='outlined'
            sx={{
                minHeight: 40,
                px: 2,
                borderRadius: 999,
                fontWeight: 600,
                color: 'common.white',
                borderColor: 'rgba(255, 255, 255, 0.4)',
                whiteSpace: 'nowrap',
                '&:hover': { borderColor: 'common.white', bgcolor: 'rgba(255, 255, 255, 0.08)' },
            }}
        >
            {member ? 'Go to puzzles' : 'Sign up'}
        </Button>
    );
}

/** The hero's board: a real puzzle the visitor can play before taking a test. */
function HeroPuzzle() {
    const [attempt, setAttempt] = useState(0);
    const [status, setStatus] = useState<'playing' | 'missed' | 'solved'>('playing');
    const retry = () => {
        setStatus('playing');
        setAttempt((n) => n + 1);
    };
    return (
        <Box>
            <RushBoard
                key={attempt}
                puzzle={HERO_PUZZLE}
                playAs='white'
                onWrongMove={() => setStatus('missed')}
                onComplete={() => setStatus('solved')}
            />
            <Stack
                direction='row'
                sx={{
                    mt: 1.25,
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1,
                    minHeight: 40,
                }}
            >
                <Typography
                    role='status'
                    sx={{
                        ...bodyFontSx,
                        fontSize: '1rem',
                        color:
                            status === 'solved'
                                ? '#7FD66B'
                                : status === 'missed'
                                  ? '#FF8A7A'
                                  : MUTED,
                    }}
                >
                    {status === 'solved'
                        ? 'Solved! Ne7+ Nxe7 Qd8+ and Qf8 is mate.'
                        : status === 'missed'
                          ? 'Not quite. Look for a check.'
                          : 'White to move. Find the tactic.'}
                </Typography>
                {status !== 'playing' && (
                    <Button onClick={retry} sx={{ color: MUTED, minHeight: 40, flexShrink: 0 }}>
                        {status === 'solved' ? 'Play again' : 'Try again'}
                    </Button>
                )}
            </Stack>
        </Box>
    );
}
