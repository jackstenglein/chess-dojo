'use client';

import { Link } from '@/components/navigation/Link';
import Avatar from '@/profile/Avatar';
import {
    WcLeaderboard,
    WcLeaderboardEntry,
    WcOverallLeaderboard,
} from '@jackstenglein/chess-dojo-common/src/wcLive/api';
import CloseIcon from '@mui/icons-material/Close';
import InfoIcon from '@mui/icons-material/InfoOutlined';
import {
    Alert,
    Box,
    Button,
    IconButton,
    Paper,
    Popover,
    Stack,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';
import { useLocalStorage } from 'usehooks-ts';
import { BELOW_THREE_COLUMNS, PHONE } from './liveLayout';
import { getOverallLeaderboard } from './wcLiveApi';

export type GuessState =
    | { kind: 'signed-out' }
    | { kind: 'game-over' }
    | { kind: 'not-live' }
    | {
          kind: 'open';
          moveLabel: string;
          guessSan?: string;
          /** The reply guessed after the guess: it counts if the guess is played. */
          replySan?: string;
          saving: boolean;
          error?: string;
          /** Senseis move pieces for analysis, so they hold Alt to guess. */
          altToGuess?: boolean;
      };

interface GuessPanelProps {
    state: GuessState;
    onGoLive: () => void;
    /** Right guesses and moves guessed among the moves played. */
    score?: { correct: number; guessed: number };
    /**
     * The panel sits above the stream in the fan view's two columns. It takes
     * its short form there too, which leaves the stream more of the screen.
     */
    shortInTwoColumns?: boolean;
}

export function GuessPanel({ state, onGoLive, score, shortInTwoColumns }: GuessPanelProps) {
    // In its short form the title and the guess share a line, which keeps the
    // panel low enough to sit under the board or beside it. A phone always has
    // the short form.
    const short = shortInTwoColumns ? BELOW_THREE_COLUMNS : PHONE;
    // The lines after the first one.
    const ownLine = { [short]: { flexBasis: '100%' } };
    const lowerLine = { [short]: { flexBasis: '100%', order: 1 } };

    // Once hidden, the instructions stay hidden; the ⓘ by the leaderboard has them all.
    // Someone who has guessed once knows how it works, so a guess hides them too.
    const [hideHowTo, setHideHowTo] = useLocalStorage('wcLive.hideHowTo', false);
    const hasGuessed = (score?.guessed ?? 0) > 0 || (state.kind === 'open' && !!state.guessSan);
    useEffect(() => {
        if (hasGuessed) {
            setHideHowTo(true);
        }
    }, [hasGuessed, setHideHowTo]);
    const hasScore = !!score && score.guessed > 0;
    return (
        <Paper
            elevation={8}
            data-testid='guess-panel'
            sx={{
                p: 2,
                border: 2,
                borderColor: 'primary.main',
                borderRadius: 2,
                [short]: {
                    px: 1.5,
                    py: 1,
                    // The blue border is enough to find the short panel.
                    boxShadow: 'none',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'baseline',
                    columnGap: 1,
                },
            }}
        >
            <Typography
                variant='subtitle1'
                sx={{
                    fontWeight: 700,
                    [short]: { fontSize: '0.875rem', flexGrow: hasScore ? 0 : 1 },
                }}
            >
                Guess the move
            </Typography>
            {hasScore && (
                // In the short form the score is short too and shares the title's line.
                <Typography
                    variant='body2'
                    color='text.secondary'
                    title='Moves guessed right in this game'
                    data-testid='guess-score-short'
                    sx={{
                        display: 'none',
                        fontVariantNumeric: 'tabular-nums',
                        [short]: { display: 'block', flexGrow: 1 },
                    }}
                >
                    {score.correct}/{score.guessed}
                </Typography>
            )}
            {state.kind === 'signed-out' && (
                <Typography variant='body2' sx={{ mt: 1, ...ownLine }}>
                    <Link
                        href={`/signin?redirectUri=${encodeURIComponent('/world-championship/live')}`}
                    >
                        Sign in
                    </Link>{' '}
                    to guess each move before it is played and get on the leaderboard.
                </Typography>
            )}
            {state.kind === 'game-over' && (
                <Typography variant='body2' sx={{ mt: 1, ...ownLine }}>
                    This game is over. Guessing opens again for the next game.
                </Typography>
            )}
            {state.kind === 'not-live' && (
                <Stack direction='row' spacing={1} sx={{ mt: 1, alignItems: 'center', ...ownLine }}>
                    <Typography variant='body2'>You can guess from the live position.</Typography>
                    <Button size='small' variant='contained' onClick={onGoLive}>
                        Go live
                    </Button>
                </Stack>
            )}
            {state.kind === 'open' && (
                <>
                    {!hideHowTo && (
                        <Stack
                            direction='row'
                            sx={{ mt: 1, alignItems: 'flex-start', ...lowerLine }}
                        >
                            <Typography variant='body2' sx={{ flexGrow: 1 }}>
                                {state.altToGuess ? (
                                    <>
                                        Hold <b>Alt</b> to see the live position and move a piece to
                                        guess
                                    </>
                                ) : (
                                    'Drag a piece to guess'
                                )}{' '}
                                <b>{state.moveLabel}</b>. Then drag one of the other side&apos;s
                                pieces to guess the reply too: it counts if your first guess is
                                played. You can change both until the moves are played.
                            </Typography>
                            <IconButton
                                size='small'
                                aria-label='Hide these instructions'
                                title='Hide these instructions'
                                onClick={() => setHideHowTo(true)}
                                sx={{ mt: -0.5, mr: -0.5 }}
                            >
                                <CloseIcon fontSize='small' />
                            </IconButton>
                        </Stack>
                    )}
                    <Typography
                        sx={{
                            mt: 1,
                            fontSize: '1.25rem',
                            fontWeight: 800,
                            [short]: { mt: 0, fontSize: '1rem' },
                        }}
                    >
                        {state.saving
                            ? 'Saving…'
                            : state.guessSan
                              ? `Your guess: ${state.guessSan}`
                              : 'No guess yet'}
                        {!state.saving && state.guessSan && state.replySan && (
                            <Box
                                component='span'
                                title='Your guess for the reply. It counts if your first guess is played.'
                                sx={{ fontWeight: 600, color: 'info.main', ml: 1 }}
                            >
                                then {state.replySan}
                            </Box>
                        )}
                    </Typography>
                    {state.error && (
                        <Alert severity='warning' sx={{ mt: 1, ...lowerLine }}>
                            {state.error}
                        </Alert>
                    )}
                </>
            )}
            {hasScore && (
                <Typography
                    variant='body2'
                    color='text.secondary'
                    sx={{ mt: 1, [short]: { display: 'none' } }}
                >
                    This game: {score.correct} of {score.guessed} guessed right
                </Typography>
            )}
        </Paper>
    );
}

interface LeaderboardProps {
    gameName: string;
    leaderboard?: WcLeaderboard;
    username?: string;
    /** About six players in view, the rest scroll, so what is under it stays in view. */
    compact?: boolean;
}

const TOP = 50;

/** Gold, silver and bronze for the first three places. */
const MEDALS = ['#f4c430', '#c0c6cc', '#cd8a4f'];

/** The overall leaderboard reads every game, so it is fetched once a minute. */
const OVERALL_POLL_MS = 60_000;

/**
 * "WHO'S A GM TODAY": right guesses in this game, move 1 included, or over the
 * whole match.
 */
export function Leaderboard({ gameName, leaderboard, username, compact }: LeaderboardProps) {
    // Read after the first render, which must match the server's.
    const [tab, setTab] = useLocalStorage<'game' | 'overall'>('wcLive.leaderboardTab', 'game', {
        initializeWithValue: false,
    });
    const overallShown = tab === 'overall';
    const [overall, setOverall] = useState<WcOverallLeaderboard>();
    // Read again on each new move of the game, and now and then besides.
    const plies = leaderboard?.plies;
    useEffect(() => {
        if (!overallShown) {
            return;
        }
        let cancelled = false;
        const load = () =>
            getOverallLeaderboard()
                .then(
                    (l) =>
                        !cancelled &&
                        // A board missing a game it had before is a failed read, not news.
                        setOverall((prev) => (prev && l.games < prev.games ? prev : l)),
                )
                .catch(() => undefined);
        void load();
        const timer = setInterval(() => void load(), OVERALL_POLL_MS);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [overallShown, plies]);

    const entries: WcLeaderboardEntry[] =
        (overallShown ? overall?.entries : leaderboard?.entries) ?? [];
    const myIndex = entries.findIndex((e) => e.username === username);
    const shown = entries.slice(0, TOP);

    // Ties share a rank.
    const ranks: number[] = [];
    entries.forEach((e, i) => {
        ranks.push(i > 0 && entries[i - 1].correct === e.correct ? ranks[i - 1] : i + 1);
    });

    const row = (i: number) => {
        const e = entries[i];
        const me = e.username === username;
        const medal = MEDALS[ranks[i] - 1];
        return (
            <Stack
                key={e.username}
                direction='row'
                spacing={1.25}
                data-testid='leaderboard-row'
                sx={{
                    alignItems: 'center',
                    px: 1,
                    py: 0.75,
                    borderRadius: 1.5,
                    bgcolor: me ? 'action.selected' : undefined,
                    '&:hover': { bgcolor: me ? 'action.selected' : 'action.hover' },
                }}
            >
                <Box
                    sx={{
                        width: 24,
                        height: 24,
                        flexShrink: 0,
                        borderRadius: '50%',
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        bgcolor: medal ?? 'transparent',
                        color: medal ? '#1a1a1a' : 'text.secondary',
                    }}
                >
                    {ranks[i]}
                </Box>
                <Avatar username={e.username} displayName={e.displayName} size={26} />
                <Typography
                    noWrap
                    sx={{
                        flexGrow: 1,
                        minWidth: 0,
                        fontWeight: me ? 800 : 600,
                        fontSize: '0.9rem',
                    }}
                >
                    {/* The name people chose, not the account ID (google_1234…). The
                        link still goes to the profile by ID. */}
                    <Link href={`/profile/${e.username}`} sx={{ color: 'text.primary' }}>
                        {e.displayName || e.username}
                    </Link>
                </Typography>
                <Box
                    sx={{
                        flexShrink: 0,
                        minWidth: 32,
                        px: 1,
                        py: 0.25,
                        borderRadius: 5,
                        textAlign: 'center',
                        fontWeight: 800,
                        fontSize: '0.85rem',
                        fontVariantNumeric: 'tabular-nums',
                        bgcolor: 'action.hover',
                    }}
                    title={`${e.correct} of ${e.guessed} moves guessed right`}
                >
                    {e.correct}
                </Box>
            </Stack>
        );
    };

    let caption: string;
    if (overallShown) {
        caption = `Whole match · moves guessed right${
            overall ? ` · ${overall.games} game${overall.games === 1 ? '' : 's'}` : ''
        }`;
    } else {
        caption = `${gameName} · moves guessed right${
            leaderboard ? ` · after ${Math.ceil(leaderboard.plies / 2)} moves` : ''
        }`;
    }

    return (
        <Paper variant='outlined' sx={{ p: 2 }} data-testid='wc-leaderboard'>
            <Stack direction='row' sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant='h6' sx={{ fontWeight: 900, letterSpacing: '0.02em' }}>
                    WHO&apos;S A GM TODAY
                </Typography>
                <HowItWorks />
            </Stack>
            <ToggleButtonGroup
                size='small'
                exclusive
                value={tab}
                onChange={(_, value: 'game' | 'overall' | null) => value && setTab(value)}
                aria-label='Leaderboard'
                sx={{ my: 0.75, '& .MuiToggleButton-root': { py: 0.25, px: 1.25 } }}
            >
                <ToggleButton value='game'>This game</ToggleButton>
                <ToggleButton value='overall'>Overall</ToggleButton>
            </ToggleButtonGroup>
            <Typography variant='caption' component='div' color='text.secondary'>
                {caption}
            </Typography>
            {entries.length === 0 ? (
                <Typography variant='body2' sx={{ mt: 1.5 }}>
                    {overallShown && !overall
                        ? 'Loading…'
                        : 'No right guesses yet. Guess the next move to get on the board.'}
                </Typography>
            ) : (
                <Stack
                    spacing={0.25}
                    sx={{
                        maxHeight: compact ? 248 : { xs: 420, lg: 260 },
                        overflowY: 'auto',
                        mt: 1.5,
                        mx: -1,
                    }}
                >
                    {shown.map((_, i) => row(i))}
                    {myIndex >= TOP && (
                        <>
                            <Typography
                                variant='caption'
                                color='text.secondary'
                                sx={{ textAlign: 'center' }}
                            >
                                ⋯
                            </Typography>
                            {row(myIndex)}
                        </>
                    )}
                </Stack>
            )}
        </Paper>
    );
}

/** The ⓘ by the leaderboard: everything about guessing and the leaderboard. */
function HowItWorks() {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    return (
        <>
            <IconButton
                size='small'
                aria-label='How guess the move works'
                title='How it works'
                onClick={(e) => setAnchor(e.currentTarget)}
            >
                <InfoIcon fontSize='small' />
            </IconButton>
            <Popover
                disableScrollLock
                open={!!anchor}
                anchorEl={anchor}
                onClose={() => setAnchor(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            >
                <Box sx={{ p: 2, maxWidth: 340 }}>
                    <Typography variant='subtitle2' sx={{ fontWeight: 800, mb: 1 }}>
                        How guess the move works
                    </Typography>
                    <Typography variant='body2' component='div'>
                        <Box component='ul' sx={{ pl: 2.5, my: 0, '& li': { mb: 0.75 } }}>
                            <li>
                                Sign in, then drag a piece on the live board to guess the next move.
                                Senseis hold <b>Alt</b> while they move, since their moves go on the
                                analysis board. Away from the live position, Alt shows it until you
                                let go.
                            </li>
                            <li>
                                Change your guess as often as you like until the move is played.
                                Move 1 is open until the game starts.
                            </li>
                            <li>
                                Once you have guessed, drag one of the other side&apos;s pieces to
                                guess the reply too (a blue arrow). It counts only if your first
                                guess is played; otherwise it is dropped.
                            </li>
                            <li>Every move you guess right is a point, move 1 included.</li>
                            <li>
                                Each game has its own leaderboard, and Overall adds up the whole
                                match. Ties share a place. You are highlighted if you are on it.
                            </li>
                            <li>Moves you guessed right turn green in the notation.</li>
                        </Box>
                    </Typography>
                </Box>
            </Popover>
        </>
    );
}
