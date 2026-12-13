import { EventType, trackEvent } from '@/analytics/events';
import { metaLead } from '@/analytics/meta';
import { anton } from '@/components/landing/fonts';
import { Link } from '@/components/navigation/Link';
import { fontFamily } from '@/style/font';
import { TacticsForgerCohortRatings } from '@jackstenglein/chess-dojo-common/src/tacticsTrainer/api';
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
import { useMemo, useState } from 'react';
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
import { closestCohort, CohortRow, cohortRows, placeAmongCohorts } from '../assessment/cohorts';
import { AREAS, AssessmentEstimate, AssessmentResponse } from '../assessment/model';
import { AREA_LABELS, CHECKOUT_HINT, COUPON, provisionalLabel } from '../content';
import { submitTacticsLead, tacticsLeadSchema } from '../tacticsLead';
import { formatSeconds } from './PuzzleReview';
import { useCopyCode } from './useCopyCode';

export const GUIDE_ELEMENT_ID = 'guide';

/** Shown in place of the hero once the test is done. */
export function Results({
    result,
    responses,
    cohorts,
    guideUnlocked,
    onGuideUnlocked,
    onRetake,
    onReview,
}: {
    result: AssessmentEstimate;
    responses: AssessmentResponse[];
    /** Opens the review on the puzzle at this index. */
    onReview: (index: number) => void;
    /** The Forger cohort ratings, or undefined while they load. */
    cohorts?: TacticsForgerCohortRatings[];
    guideUnlocked: boolean;
    onGuideUnlocked: () => void;
    onRetake: () => void;
}) {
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
                    <Condensed
                        sx={{
                            mb: 1,
                            color: ORANGE,
                            fontSize: '1.15rem',
                            letterSpacing: '0.04em',
                            textTransform: 'uppercase',
                        }}
                    >
                        Your provisional tactics rating
                    </Condensed>
                    <Stack direction='row' sx={{ alignItems: 'baseline', gap: 2 }}>
                        <Display>{result.overall.rating}</Display>
                        <Typography sx={{ color: MUTED, fontSize: '1.25rem' }}>
                            {provisionalLabel(result.overall.sd)}
                        </Typography>
                    </Stack>

                    <AreaTiles result={result} />
                    <PuzzleStrip responses={responses} onReview={onReview} />
                    <CohortComparison result={result} cohorts={cohorts} />

                    <Button onClick={onRetake} sx={{ mt: 2, ml: -1, color: MUTED, minHeight: 44 }}>
                        Take the test again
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
                            result={result}
                            unlocked={guideUnlocked}
                            onUnlocked={onGuideUnlocked}
                        />
                    </Box>
                </Box>
            </Box>
        </TopGround>
    );
}

function AreaTiles({ result }: { result: AssessmentEstimate }) {
    return (
        <Box
            component='ul'
            aria-label='Your rating by area'
            sx={{
                m: 0,
                mt: 3,
                p: 0,
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: { xs: 1.5, md: 2 },
                maxWidth: '36rem',
            }}
        >
            {AREAS.map((area) => (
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
                        {result.areas[area].rating}
                    </Condensed>
                    <Typography variant='body2' sx={{ color: MUTED }}>
                        {provisionalLabel(result.areas[area].sd)}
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
    result,
    cohorts,
}: {
    result: AssessmentEstimate;
    cohorts?: TacticsForgerCohortRatings[];
}) {
    const rows = useMemo(() => cohortRows(cohorts ?? []), [cohorts]);
    const closest = closestCohort(rows, result.overall.rating);
    if (!closest) {
        return null;
    }

    const { below, above } = placeAmongCohorts(rows, result.overall.rating);
    const rated = rows.filter((row) => row.overall !== null);
    const at = rated.indexOf(closest);
    const shown = rated.slice(Math.max(0, at - 2), at + 3);
    type Line = { you: true } | { you: false; row: CohortRow };
    const lines: Line[] = shown.map((row) => ({ you: false, row }));
    // Rows run from low cohorts to high: the visitor goes after the last median they reach.
    const index = shown.reduce(
        (last, row, i) => ((row.overall ?? 0) <= result.overall.rating ? i + 1 : last),
        0,
    );
    lines.splice(index, 0, { you: true });

    const cell = (value: number | null | undefined) =>
        value === null || value === undefined ? '–' : value;

    return (
        <Box sx={{ mt: 4, maxWidth: '36rem' }}>
            <Condensed component='h2' sx={{ fontSize: '1.5rem', fontWeight: 500 }}>
                How you stack up against Dojoers
            </Condensed>
            <Body sx={{ mt: 0.5, fontSize: '1rem' }}>
                Median Tactics Forger ratings of ChessDojo members, by Dojo cohort.{' '}
                {below && above ? (
                    <>
                        You fall between the <strong>{below.cohort}</strong> and{' '}
                        <strong>{above.cohort}</strong> cohorts.
                    </>
                ) : below ? (
                    <>
                        You are above every cohort&apos;s median, even{' '}
                        <strong>{below.cohort}</strong>.
                    </>
                ) : above ? (
                    <>
                        You are below every cohort&apos;s median, even{' '}
                        <strong>{above.cohort}</strong>.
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
                        {AREAS.map((area) => (
                            <th key={area}>{AREA_LABELS[area]}</th>
                        ))}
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
                                    {AREAS.map((area) => (
                                        <td key={area}>{result.areas[area].rating}</td>
                                    ))}
                                </Box>
                            ) : (
                                <tr key={line.row.cohort}>
                                    <td>
                                        {line.row.cohort}{' '}
                                        <Box
                                            component='span'
                                            sx={{ color: MUTED, fontSize: '0.8rem' }}
                                        >
                                            ({line.row.players})
                                        </Box>
                                    </td>
                                    {AREAS.map((area) => (
                                        <td key={area}>{cell(line.row.medians[area])}</td>
                                    ))}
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
    result,
    unlocked,
    onUnlocked,
}: {
    result: AssessmentEstimate;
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
            ratings: {
                overall: result.overall.rating,
                opening: result.areas.opening.rating,
                middlegame: result.areas.middlegame.rating,
                endgame: result.areas.endgame.rating,
            },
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
        trackEvent(EventType.TacticsTestLead, { overall: result.overall.rating });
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
