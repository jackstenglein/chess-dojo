import { Box, Button, Stack, Typography } from '@mui/material';
import { Condensed, HAIRLINE, INK_RAISED, MUTED } from '../../class/sections/shared';
import { primaryButtonSx } from '../../rush/sections/parts';
import { closestCohort, CohortRow } from '../assessment/cohorts';
import { AssessmentEstimate, Estimate, TestKind, TESTS } from '../assessment/model';
import { OVERALL_LABEL, provisionalLabel, TEST_LENGTH, TEST_LOOK } from '../content';

/** The id of the test boxes, where every "take the test" button elsewhere scrolls to. */
export const TESTS_ELEMENT_ID = 'tests';

/** A finished test: its rating and the cohort rows it is compared with. */
export interface TestResult {
    estimate: AssessmentEstimate;
    solved: number;
    total: number;
}

/** The overall rating: the average of the three tests, once all three are done. */
export function overallEstimate(
    results: Partial<Record<TestKind, TestResult>>,
): Estimate | undefined {
    const done = TESTS.map((test) => results[test]?.estimate.overall);
    if (done.some((estimate) => !estimate)) {
        return undefined;
    }
    const estimates = done as Estimate[];
    return {
        rating: Math.round(
            estimates.reduce((sum, estimate) => sum + estimate.rating, 0) / estimates.length,
        ),
        sd: Math.round(
            Math.sqrt(estimates.reduce((sum, estimate) => sum + estimate.sd ** 2, 0)) /
                estimates.length,
        ),
    };
}

/**
 * The ratings sent with the guide request: each finished test, Middlegames' two areas,
 * and as `overall` the average of the tests done.
 */
export function leadRatings(results: Partial<Record<TestKind, TestResult>>) {
    const rating = (test: TestKind) => results[test]?.estimate.overall.rating;
    const done = TESTS.flatMap((test) => {
        const value = rating(test);
        return value === undefined ? [] : [value];
    });
    const areas = results.middlegames?.estimate.areas;
    return {
        overall: Math.round(done.reduce((sum, value) => sum + value, 0) / Math.max(1, done.length)),
        opening: rating('openings'),
        middlegame: rating('middlegames'),
        endgame: rating('endgames'),
        themes: areas?.themes?.rating,
        mates: areas?.mates?.rating,
    };
}

/** "Closest to the 1300-1400 cohort", or nothing while the cohorts load. */
function cohortLine(rows: CohortRow[] | undefined, rating: number): string | undefined {
    const closest = rows ? closestCohort(rows, rating) : undefined;
    return closest ? `Closest to the ${closest.cohort} cohort` : undefined;
}

/**
 * One box per test: Start test before it is taken, its rating after. `tests` picks
 * which boxes to show, in order.
 */
export function TestCards({
    tests = TESTS,
    results,
    cohortRows,
    onStart,
    onOpen,
}: {
    tests?: readonly TestKind[];
    results: Partial<Record<TestKind, TestResult>>;
    /** Each test's cohort rows, once loaded. */
    cohortRows?: Partial<Record<TestKind, CohortRow[]>>;
    onStart: (test: TestKind) => void;
    /** Opens a finished test's results. */
    onOpen: (test: TestKind) => void;
}) {
    return (
        <Box
            component='ul'
            sx={{
                m: 0,
                p: 0,
                display: 'grid',
                gridTemplateColumns: {
                    xs: '1fr',
                    sm: `repeat(${Math.min(tests.length, 3)}, minmax(0, 1fr))`,
                },
                gap: { xs: 1.5, md: 2 },
            }}
        >
            {tests.map((test) => (
                <TestCard
                    key={test}
                    test={test}
                    result={results[test]}
                    cohortRows={cohortRows?.[test]}
                    onStart={() => onStart(test)}
                    onOpen={() => onOpen(test)}
                />
            ))}
        </Box>
    );
}

function TestCard({
    test,
    result,
    cohortRows,
    onStart,
    onOpen,
}: {
    test: TestKind;
    result?: TestResult;
    cohortRows?: CohortRow[];
    onStart: () => void;
    onOpen: () => void;
}) {
    const look = TEST_LOOK[test];
    const rating = result?.estimate.overall;
    const cohort = rating ? cohortLine(cohortRows, rating.rating) : undefined;
    return (
        <Stack
            component='li'
            sx={{
                listStyle: 'none',
                p: { xs: 2, md: 2.5 },
                borderRadius: 2.5,
                border: `1px solid ${HAIRLINE}`,
                borderTop: `4px solid ${look.color}`,
                bgcolor: INK_RAISED,
                gap: 1,
            }}
        >
            <Condensed
                component='h3'
                sx={{
                    m: 0,
                    color: look.color,
                    fontSize: '1.35rem',
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                }}
            >
                {look.label}
            </Condensed>
            {rating ? (
                <>
                    <Stack direction='row' sx={{ alignItems: 'baseline', gap: 1.25 }}>
                        <Condensed sx={{ fontSize: '2.6rem', lineHeight: 1 }}>
                            {rating.rating}
                        </Condensed>
                        <Typography variant='body2' sx={{ color: MUTED }}>
                            {provisionalLabel(rating.sd)}
                        </Typography>
                    </Stack>
                    <Typography variant='body2' sx={{ color: MUTED, minHeight: '1.25rem' }}>
                        {result && `Solved ${result.solved} of ${result.total}`}
                        {cohort && ` · ${cohort}`}
                    </Typography>
                    <Stack direction='row' sx={{ mt: 'auto', pt: 1, gap: 1 }}>
                        <Button
                            variant='outlined'
                            color='inherit'
                            onClick={onOpen}
                            sx={{ minHeight: 44, flexGrow: 1, fontWeight: 600 }}
                        >
                            See results
                        </Button>
                        <Button onClick={onStart} sx={{ minHeight: 44, color: MUTED }}>
                            Retake
                        </Button>
                    </Stack>
                </>
            ) : (
                <>
                    <Typography
                        sx={{ color: 'rgba(255,255,255,0.85)', fontSize: '1rem', flexGrow: 1 }}
                    >
                        {look.description}
                    </Typography>
                    <Typography variant='body2' sx={{ color: MUTED }}>
                        {TEST_LENGTH}
                    </Typography>
                    <Button
                        variant='contained'
                        size='large'
                        onClick={onStart}
                        sx={{
                            ...primaryButtonSx,
                            mt: 'auto',
                            width: 1,
                            bgcolor: look.color,
                            color: 'common.white',
                            '&:hover': { bgcolor: look.color, filter: 'brightness(1.12)' },
                        }}
                    >
                        {look.start}
                    </Button>
                </>
            )}
        </Stack>
    );
}

/**
 * The overall rating once all three tests are done, or how many are left before it.
 */
export function OverallCard({
    results,
    cohortRows,
    stacked = false,
}: {
    results: Partial<Record<TestKind, TestResult>>;
    cohortRows?: CohortRow[];
    /** One line under another, for a narrow column. */
    stacked?: boolean;
}) {
    const overall = overallEstimate(results);
    const done = TESTS.filter((test) => results[test]).length;
    const cohort = overall ? cohortLine(cohortRows, overall.rating) : undefined;
    return (
        <Stack
            direction={stacked ? 'column' : { xs: 'column', sm: 'row' }}
            sx={{
                p: { xs: 2, md: 2.5 },
                borderRadius: 2,
                border: `1px solid ${HAIRLINE}`,
                bgcolor: INK_RAISED,
                // A stripe in the three tests' colors: the overall rating is all three.
                borderTop: '4px solid transparent',
                borderImage: `linear-gradient(90deg, ${TESTS.map((test) => TEST_LOOK[test].color).join(', ')}) 1`,
                borderImageSlice: '1 0 0 0',
                alignItems: stacked ? 'flex-start' : { sm: 'center' },
                gap: stacked ? 0.5 : { xs: 0.5, sm: 2.5 },
            }}
        >
            <Condensed
                sx={{
                    fontSize: '1.2rem',
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                    whiteSpace: 'nowrap',
                }}
            >
                Overall {OVERALL_LABEL.toLowerCase()} rating
            </Condensed>
            {overall ? (
                <>
                    <Stack direction='row' sx={{ alignItems: 'baseline', gap: 1.25 }}>
                        <Condensed sx={{ fontSize: '2.6rem', lineHeight: 1 }}>
                            {overall.rating}
                        </Condensed>
                        <Typography variant='body2' sx={{ color: MUTED }}>
                            {provisionalLabel(overall.sd)}
                        </Typography>
                    </Stack>
                    <Typography variant='body2' sx={{ color: MUTED }}>
                        The average of your three tests{cohort && ` · ${cohort}`}
                    </Typography>
                </>
            ) : (
                <Typography sx={{ color: 'rgba(255,255,255,0.85)' }}>
                    {done === 0
                        ? 'Take all three tests for your overall rating, the average of the three.'
                        : `${done} of 3 tests done. Finish the other ${3 - done === 1 ? 'one' : 'two'} for your overall rating, the average of the three.`}
                </Typography>
            )}
            <Box sx={{ ml: stacked ? 0 : { sm: 'auto' }, mt: stacked ? 1 : { xs: 1, sm: 0 } }}>
                <TestProgress results={results} />
            </Box>
        </Stack>
    );
}

/** One numbered circle per test, filled with a check once that test is done. */
export function TestProgress({ results }: { results: Partial<Record<TestKind, TestResult>> }) {
    const done = TESTS.filter((test) => results[test]).length;
    return (
        <Stack
            direction='row'
            role='img'
            aria-label={`${done} of 3 tests done`}
            sx={{ alignItems: 'center', gap: 1 }}
        >
            {TESTS.map((test, index) => {
                const finished = !!results[test];
                const color = TEST_LOOK[test].color;
                return (
                    <Stack key={test} direction='row' sx={{ alignItems: 'center', gap: 1 }}>
                        {index > 0 && (
                            <Box
                                aria-hidden
                                sx={{
                                    width: 18,
                                    height: 2,
                                    borderRadius: 1,
                                    bgcolor: finished ? color : HAIRLINE,
                                }}
                            />
                        )}
                        <Box
                            title={`${TEST_LOOK[test].label}: ${finished ? 'done' : 'not taken yet'}`}
                            sx={{
                                width: 34,
                                height: 34,
                                borderRadius: '50%',
                                display: 'grid',
                                placeItems: 'center',
                                fontWeight: 700,
                                fontSize: '0.95rem',
                                border: `2px solid ${finished ? color : 'rgba(255, 255, 255, 0.28)'}`,
                                bgcolor: finished ? color : 'transparent',
                                color: finished ? 'common.white' : 'rgba(255, 255, 255, 0.6)',
                            }}
                        >
                            {finished ? '✓' : index + 1}
                        </Box>
                    </Stack>
                );
            })}
        </Stack>
    );
}
