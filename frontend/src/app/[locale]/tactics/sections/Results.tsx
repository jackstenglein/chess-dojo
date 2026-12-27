import { EventType, trackEvent } from '@/analytics/events';
import { metaLead } from '@/analytics/meta';
import { anton } from '@/components/landing/fonts';
import { Link } from '@/components/navigation/Link';
import { fontFamily } from '@/style/font';
import { Check } from '@mui/icons-material';
import {
    Box,
    Button,
    Checkbox,
    FormControlLabel,
    Stack,
    TextField,
    Typography,
} from '@mui/material';
import { useState } from 'react';
import { getAttribution } from '../../class/classLead';
import {
    Body,
    Condensed,
    HAIRLINE,
    INK_RAISED,
    MUTED,
    ORANGE,
    scrollToOffer,
} from '../../class/sections/shared';
import { CopyIcon } from '../../rush/sections/CopyCode';
import { TopGround } from '../../rush/sections/Hero';
import {
    DANGER,
    Display,
    primaryButtonSx,
    secondaryButtonSx,
    SUCCESS,
} from '../../rush/sections/parts';
import { closestCohort, CohortRow, placeAmongCohorts } from '../assessment/cohorts';
import {
    AssessmentEstimate,
    AssessmentResponse,
    TEST_AREAS,
    TestKind,
    TESTS,
} from '../assessment/model';
import { AREA_LABELS, CHECKOUT_HINT, COUPON, provisionalLabel, TEST_LOOK } from '../content';
import { submitTacticsLead, tacticsLeadSchema } from '../tacticsLead';
import { formatSeconds } from './PuzzleReview';
import { leadRatings, OverallCard, TestCards, TestResult } from './TestCards';
import { useCopyCode } from './useCopyCode';

export const GUIDE_ELEMENT_ID = 'guide';

/**
 * One test's results, shown in place of the hero when that test is done: the rating,
 * the puzzles, the other tests to take next, how it compares with Dojoers, and the
 * code and the guide.
 */
export function Results({
    test,
    result,
    responses,
    results,
    cohortRows,
    overallRows,
    guideUnlocked,
    onGuideUnlocked,
    onStart,
    onOpen,
    onHome,
    onReview,
}: {
    test: TestKind;
    result: AssessmentEstimate;
    responses: AssessmentResponse[];
    /** Every finished test, this one included. */
    results: Partial<Record<TestKind, TestResult>>;
    /** Each test's cohort rows, once loaded. */
    cohortRows?: Partial<Record<TestKind, CohortRow[]>>;
    overallRows?: CohortRow[];
    /** Opens the review on the puzzle at this index. */
    onReview: (index: number) => void;
    guideUnlocked: boolean;
    onGuideUnlocked: () => void;
    /** Starts a test: this one again, or another. */
    onStart: (test: TestKind) => void;
    /** Opens another finished test's results. */
    onOpen: (test: TestKind) => void;
    /** Back to the three boxes. */
    onHome: () => void;
}) {
    const look = TEST_LOOK[test];
    const others = TESTS.filter((other) => other !== test);
    return (
        <TopGround>
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 27rem)' },
                    columnGap: 8,
                    rowGap: 4,
                    alignItems: 'start',
                    mt: { xs: 3, md: 7 },
                }}
            >
                <Box>
                    <Button onClick={onHome} sx={{ mb: 1, ml: -1, color: MUTED, minHeight: 44 }}>
                        ← All tests
                    </Button>
                    <Condensed
                        sx={{
                            mb: 1,
                            color: look.color,
                            fontSize: '1.15rem',
                            letterSpacing: '0.04em',
                            textTransform: 'uppercase',
                        }}
                    >
                        Your provisional {look.label} rating
                    </Condensed>
                    <Stack direction='row' sx={{ alignItems: 'baseline', gap: 2 }}>
                        <Display>{result.overall.rating}</Display>
                        <Typography sx={{ color: MUTED, fontSize: '1.25rem' }}>
                            {provisionalLabel(result.overall.sd)}
                        </Typography>
                    </Stack>

                    {TEST_AREAS[test].length > 1 && <AreaTiles test={test} result={result} />}
                    <PuzzleStrip responses={responses} onReview={onReview} />

                    <Box sx={{ mt: 4, maxWidth: '44rem' }}>
                        <Condensed component='h2' sx={{ fontSize: '1.5rem', fontWeight: 500 }}>
                            {others.every((other) => results[other])
                                ? 'Your three tests'
                                : 'Take the other tests'}
                        </Condensed>
                        <Box sx={{ mt: 1.5 }}>
                            <OverallCard results={results} cohortRows={overallRows} stacked />
                        </Box>
                        <Box sx={{ mt: 1.5 }}>
                            <TestCards
                                tests={others}
                                results={results}
                                cohortRows={cohortRows}
                                onStart={onStart}
                                onOpen={onOpen}
                            />
                        </Box>
                    </Box>

                    <CohortComparison
                        rating={result.overall.rating}
                        label={look.label}
                        rows={cohortRows?.[test]}
                    />

                    <Button
                        onClick={() => onStart(test)}
                        sx={{ mt: 2, ml: -1, color: MUTED, minHeight: 44 }}
                    >
                        Take the {look.label} test again
                    </Button>
                </Box>

                <Box
                    sx={{
                        p: { xs: 2.5, md: 3.5 },
                        bgcolor: INK_RAISED,
                        border: `1px solid rgba(247, 148, 31, 0.5)`,
                        borderRadius: 3,
                        boxShadow: '0 40px 90px -30px rgba(0, 0, 0, 0.9)',
                    }}
                >
                    <CodeReveal />
                    <Button
                        fullWidth
                        variant='contained'
                        color='dojoOrange'
                        size='large'
                        onClick={() => {
                            trackEvent(EventType.TacticsTestOfferClick, { placement: 'results' });
                            scrollToOffer();
                        }}
                        sx={{ ...primaryButtonSx, mt: 2.5 }}
                    >
                        Join the Dojo
                    </Button>
                    <Box sx={{ mt: 3, pt: 3, borderTop: `1px solid ${HAIRLINE}` }}>
                        <GuideForm
                            results={results}
                            unlocked={guideUnlocked}
                            onUnlocked={onGuideUnlocked}
                        />
                    </Box>
                </Box>
            </Box>
        </TopGround>
    );
}

function AreaTiles({ test, result }: { test: TestKind; result: AssessmentEstimate }) {
    return (
        <Box
            component='ul'
            aria-label={`Your rating for ${TEST_AREAS[test].map((area) => AREA_LABELS[area].toLowerCase()).join(' and ')}`}
            sx={{
                m: 0,
                mt: 3,
                p: 0,
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: { xs: 1.5, md: 2 },
                maxWidth: '36rem',
            }}
        >
            {TEST_AREAS[test].map((area) => (
                <Box
                    key={area}
                    component='li'
                    sx={{
                        listStyle: 'none',
                        p: { xs: 1.5, md: 2 },
                        borderRadius: 2,
                        border: `1px solid ${HAIRLINE}`,
                        bgcolor: 'rgba(255,255,255,0.03)',
                    }}
                >
                    <Typography variant='body2' sx={{ color: MUTED }}>
                        {AREA_LABELS[area]}
                    </Typography>
                    <Condensed sx={{ fontSize: { xs: '1.9rem', md: '2.3rem' }, mt: 0.5 }}>
                        {result.areas[area]?.rating}
                    </Condensed>
                    <Typography variant='body2' sx={{ color: MUTED }}>
                        {provisionalLabel(result.areas[area]?.sd ?? 0)}
                    </Typography>
                </Box>
            ))}
        </Box>
    );
}

/** One tile per puzzle, solved or missed, each opening the review on that puzzle. */
function PuzzleStrip({
    responses,
    onReview,
}: {
    responses: AssessmentResponse[];
    onReview: (index: number) => void;
}) {
    const solved = responses.filter((response) => response.solved).length;
    return (
        <Box sx={{ mt: 3, maxWidth: '36rem' }}>
            <Stack
                direction='row'
                sx={{ alignItems: 'baseline', justifyContent: 'space-between', gap: 2 }}
            >
                <Typography sx={{ color: 'common.white', fontWeight: 600 }}>
                    You solved {solved} of {responses.length}
                </Typography>
                <Button
                    onClick={() => onReview(0)}
                    sx={{ minHeight: 44, mr: -1, color: ORANGE, fontWeight: 600 }}
                >
                    Review the puzzles
                </Button>
            </Stack>
            <Box
                component='ol'
                aria-label='Your puzzles'
                sx={{
                    m: 0,
                    mt: 1,
                    p: 0,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(2.75rem, 1fr))',
                    gap: 0.75,
                }}
            >
                {responses.map((response, index) => (
                    <Box component='li' key={response.puzzleId} sx={{ listStyle: 'none' }}>
                        <Button
                            onClick={() => onReview(index)}
                            aria-label={`Puzzle ${index + 1}: ${
                                response.solved
                                    ? `solved in ${formatSeconds(response.seconds)}`
                                    : 'missed'
                            }`}
                            sx={{
                                minWidth: 0,
                                width: 1,
                                minHeight: 44,
                                borderRadius: 1.5,
                                fontWeight: 700,
                                color: response.solved ? SUCCESS : DANGER,
                                border: `1px solid ${response.solved ? SUCCESS : DANGER}`,
                                bgcolor: 'rgba(255,255,255,0.03)',
                            }}
                        >
                            {index + 1}
                        </Button>
                    </Box>
                ))}
            </Box>
        </Box>
    );
}

/** The cohorts around the visitor's rating, with the visitor's own row among them. */
function CohortComparison({
    rating,
    label,
    rows = [],
}: {
    rating: number;
    /** The test's name. */
    label: string;
    rows?: CohortRow[];
}) {
    const closest = closestCohort(rows, rating);
    if (!closest) {
        return null;
    }

    const { below, above } = placeAmongCohorts(rows, rating);
    const rated = rows.filter((row) => row.overall !== null);
    const at = rated.indexOf(closest);
    const shown = rated.slice(Math.max(0, at - 2), at + 3);
    type Line = { you: true } | { you: false; row: CohortRow };
    const lines: Line[] = shown.map((row) => ({ you: false, row }));
    // Rows run from low cohorts to high: the visitor goes after the last rating they reach.
    const index = shown.reduce((last, row, i) => ((row.overall ?? 0) <= rating ? i + 1 : last), 0);
    lines.splice(index, 0, { you: true });

    const cell = (value: number | null | undefined) =>
        value === null || value === undefined ? '–' : value;

    return (
        <Box sx={{ mt: 4, maxWidth: '36rem' }}>
            <Condensed component='h2' sx={{ fontSize: '1.5rem', fontWeight: 500 }}>
                How you stack up against Dojoers
            </Condensed>
            <Body sx={{ mt: 0.5, fontSize: '1rem' }}>
                Your {label} rating on the Dojo cohort scale, next to the cohorts around you, based
                on ChessDojo members&apos; Tactics Forger ratings.{' '}
                {below && above ? (
                    <>
                        You fall between the <strong>{below.cohort}</strong> and{' '}
                        <strong>{above.cohort}</strong> cohorts.
                    </>
                ) : below ? (
                    <>
                        You are above every cohort, even <strong>{below.cohort}</strong>.
                    </>
                ) : above ? (
                    <>
                        You are below every cohort, even <strong>{above.cohort}</strong>.
                    </>
                ) : null}
            </Body>
            <Box
                component='table'
                sx={{
                    mt: 1.5,
                    width: 1,
                    borderCollapse: 'collapse',
                    fontSize: '0.95rem',
                    '& th, & td': {
                        py: 0.75,
                        px: 1,
                        textAlign: 'right',
                        borderBottom: `1px solid ${HAIRLINE}`,
                    },
                    '& th:first-of-type, & td:first-of-type': { textAlign: 'left', pl: 0 },
                    '& th': { color: MUTED, fontWeight: 500 },
                }}
            >
                <thead>
                    <tr>
                        <th>Cohort</th>
                        <th>{label}</th>
                    </tr>
                </thead>
                <tbody>
                    {lines
                        .slice()
                        .reverse()
                        .map((line) =>
                            line.you ? (
                                <Box
                                    component='tr'
                                    key='you'
                                    sx={{ color: ORANGE, fontWeight: 700 }}
                                >
                                    <td>You</td>
                                    <td>{rating}</td>
                                </Box>
                            ) : (
                                <tr key={line.row.cohort}>
                                    <td>{line.row.cohort}</td>
                                    <td>{cell(line.row.overall)}</td>
                                </tr>
                            ),
                        )}
                </tbody>
            </Box>
        </Box>
    );
}

function CodeReveal() {
    const { copied, copy } = useCopyCode('results');
    return (
        <Box>
            <Condensed
                component='h2'
                sx={{ fontSize: { xs: '1.7rem', md: '1.9rem' }, fontWeight: 500 }}
            >
                Here is your {COUPON.percentOff}% off
            </Condensed>
            <Stack direction='row' sx={{ mt: 1.5, gap: 1.5, alignItems: 'stretch' }}>
                <Box
                    sx={{
                        flexGrow: 1,
                        display: 'grid',
                        placeItems: 'center',
                        minHeight: 60,
                        borderRadius: 2,
                        border: `2px dashed ${copied ? SUCCESS : ORANGE}`,
                        bgcolor: 'rgba(247, 148, 31, 0.08)',
                    }}
                >
                    <Box
                        component='span'
                        sx={{
                            fontFamily: (theme) => fontFamily(theme, anton),
                            fontSize: { xs: '1.75rem', md: '2rem' },
                            lineHeight: 1,
                            letterSpacing: '0.08em',
                        }}
                    >
                        {COUPON.code}
                    </Box>
                </Box>
                <Button
                    variant='outlined'
                    onClick={copy}
                    startIcon={<CopyIcon copied={copied} />}
                    sx={{ ...secondaryButtonSx, minHeight: 60, whiteSpace: 'nowrap' }}
                >
                    {copied ? 'Copied' : 'Copy code'}
                </Button>
            </Stack>
            <Typography variant='body2' sx={{ mt: 1.5, color: MUTED }}>
                {COUPON.terms} {CHECKOUT_HINT}
            </Typography>
        </Box>
    );
}

type FormState = 'idle' | 'sending' | 'failed';

/** Trades an email for the full Guide to Tactics. */
function GuideForm({
    results,
    unlocked,
    onUnlocked,
}: {
    results: Partial<Record<TestKind, TestResult>>;
    unlocked: boolean;
    onUnlocked: () => void;
}) {
    const [email, setEmail] = useState('');
    const [consent, setConsent] = useState(false);
    const [website, setWebsite] = useState('');
    const [errors, setErrors] = useState<{ email?: string; consent?: string }>({});
    const [state, setState] = useState<FormState>('idle');
    const [started, setStarted] = useState(false);

    if (unlocked) {
        return (
            <Stack role='status' direction='row' sx={{ gap: 1.5, alignItems: 'flex-start' }}>
                <Check sx={{ color: SUCCESS, mt: 0.25 }} />
                <Box>
                    <Condensed component='h2' sx={{ fontSize: '1.6rem', fontWeight: 500 }}>
                        The guide is yours.
                    </Condensed>
                    <Body sx={{ mt: 0.5, color: 'common.white' }}>
                        It is open below, and a copy with your code is in your inbox.{' '}
                        <Link href={`#${GUIDE_ELEMENT_ID}`}>Read it now</Link>.
                    </Body>
                </Box>
            </Stack>
        );
    }

    const onSubmit = async (event: { preventDefault: () => void }) => {
        event.preventDefault();
        const parsed = tacticsLeadSchema.safeParse({
            email: email.trim(),
            consent,
            ratings: leadRatings(results),
            attribution: getAttribution(),
            website,
        });
        if (!parsed.success) {
            const fields = new Set(parsed.error.issues.map((issue) => issue.path[0]));
            setErrors({
                email: fields.has('email') ? 'Enter a valid email address.' : undefined,
                consent: fields.has('consent')
                    ? 'Tick the box so we can email you the guide.'
                    : undefined,
            });
            return;
        }
        setErrors({});
        setState('sending');
        if (!(await submitTacticsLead(parsed.data))) {
            setState('failed');
            return;
        }
        metaLead();
        trackEvent(EventType.TacticsTestLead, { overall: leadRatings(results).overall });
        onUnlocked();
    };

    return (
        <Stack
            component='form'
            noValidate
            onSubmit={(event) => void onSubmit(event)}
            sx={{ gap: 2 }}
        >
            <Box>
                <Condensed component='h2' sx={{ fontSize: '1.6rem', fontWeight: 500 }}>
                    Unlock the full Guide to Tactics
                </Condensed>
                <Body sx={{ mt: 0.5, color: 'common.white' }}>
                    How the Dojo trains tactics: what to solve at your level, and how to solve so
                    the patterns stick.
                </Body>
            </Box>
            <TextField
                required
                type='email'
                label='Your email'
                autoComplete='email'
                value={email}
                onFocus={() => {
                    if (!started) {
                        setStarted(true);
                        trackEvent(EventType.TacticsTestLeadStart);
                    }
                }}
                onChange={(event) => setEmail(event.target.value)}
                error={!!errors.email}
                helperText={errors.email}
            />
            <Box
                component='input'
                aria-hidden
                tabIndex={-1}
                autoComplete='off'
                name='website'
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
                sx={{ position: 'absolute', left: '-9999px', opacity: 0 }}
            />
            <Box>
                <FormControlLabel
                    sx={{ alignItems: 'flex-start', m: 0 }}
                    control={
                        <Checkbox
                            checked={consent}
                            onChange={(event) => setConsent(event.target.checked)}
                            sx={{ p: 0, pr: 1, color: 'rgba(255,255,255,0.7)' }}
                        />
                    }
                    label={
                        <Typography variant='body2' sx={{ color: 'rgba(255,255,255,0.82)' }}>
                            Email me the guide, my code and a few ChessDojo emails about training.
                            Unsubscribe in one click. See the{' '}
                            <Link href='/privacy-policy' target='_blank'>
                                privacy policy
                            </Link>
                            .
                        </Typography>
                    }
                />
                {errors.consent && (
                    <Typography variant='caption' color='error' sx={{ display: 'block', mt: 0.5 }}>
                        {errors.consent}
                    </Typography>
                )}
            </Box>
            <Button
                type='submit'
                variant='outlined'
                color='inherit'
                size='large'
                loading={state === 'sending'}
                sx={secondaryButtonSx}
            >
                Send me the guide
            </Button>
            {state === 'failed' && (
                <Typography role='alert' variant='body2' sx={{ color: '#FF8A7A' }}>
                    We could not save your email just now. Give it a minute and try again.
                </Typography>
            )}
        </Stack>
    );
}
