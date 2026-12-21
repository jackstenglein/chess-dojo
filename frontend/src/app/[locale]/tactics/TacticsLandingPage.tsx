'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { TacticsForgerCohortRatings } from '@jackstenglein/chess-dojo-common/src/tacticsTrainer/api';
import { Box, GlobalStyles } from '@mui/material';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { rememberAttribution } from '../class/classLead';
import { ProofBand } from '../class/sections/ProofBand';
import { RatingMoves } from '../class/sections/RatingMoves';
import { pageSx } from '../class/sections/shared';
import { Faq } from '../rush/sections/Closing';
import { DojoWeek } from '../rush/sections/DojoWeek';
import { pressSx } from '../rush/sections/motion';
import { Plans } from '../rush/sections/Plans';
import { Senseis } from '../rush/sections/TheDojo';
import {
    CohortRow,
    cohortRows,
    cohortScale,
    loadCohortRatings,
    MIN_COHORT_RATING,
    overallCohortRows,
    POINTS_PER_SOLVE,
    rowsOnCohortScale,
    TEST_TAB,
} from './assessment/cohorts';
import { AssessmentResponse, Estimate, estimate, TestKind, TESTS } from './assessment/model';
import {
    FAQ,
    FAQ_HEADING,
    FORGER_TASK,
    PROGRAM_WEEK,
    programPlans,
    RATING_MOVES_COPY,
} from './content';
import { GuideSection, HowItWorks } from './sections/Below';
import { FAQ_ELEMENT_ID, FloatingNav } from './sections/FloatingNav';
import { ForgerComparison, ForgerFeatures, ForgerHelps, ForgerIntro } from './sections/Forger';
import { Hero } from './sections/Hero';
import { PuzzleReview } from './sections/PuzzleReview';
import { Results } from './sections/Results';
import { TestResult, TESTS_ELEMENT_ID } from './sections/TestCards';
import { TestScreen } from './sections/TestScreen';
import {
    saveAssessment,
    saveGuideUnlocked,
    useGuideUnlocked,
    useSavedAssessments,
} from './storage';
import { submitTacticsRun } from './tacticsRun';
import { useAssessment } from './useAssessment';

/** The site navigation is dropped on this page, as on /rush: the page has one job. */
const hideSiteNavigation = (
    <GlobalStyles styles={{ '[data-testid="navbar"]': { display: 'none !important' } }} />
);

/** Scrolls to the three test boxes, where every "take the test" button leads. */
function scrollToTests() {
    document.getElementById(TESTS_ELEMENT_ID)?.scrollIntoView({ behavior: 'smooth' });
}

export function TacticsLandingPage() {
    // Saved in this browser, so a reload keeps the results.
    const saved = useSavedAssessments();
    const guideUnlocked = useGuideUnlocked();
    const [cohorts, setCohorts] = useState<TacticsForgerCohortRatings[]>();
    /** The test whose results are open, or undefined on the boxes. */
    const [open, setOpen] = useState<TestKind>();
    /** The puzzle the review is open on, or undefined when it is closed. */
    const [reviewIndex, setReviewIndex] = useState<number>();

    useEffect(() => {
        rememberAttribution(window.location.search);
    }, []);

    // Loaded up front, so a rating is shown on the cohort scale from the start.
    useEffect(() => {
        void loadCohortRatings().then(setCohorts);
    }, []);

    /** Each test's cohort line, on the Forger's rating scale. */
    const forgerRows = useMemo(() => {
        const byTest: Partial<Record<TestKind, CohortRow[]>> = {};
        for (const test of TESTS) {
            byTest[test] = cohorts ? cohortRows(cohorts, TEST_TAB[test]) : [];
        }
        return byTest;
    }, [cohorts]);

    /**
     * The visitor's ratings, put on the cohort scale: the rating shown is the cohort the
     * visitor would be in, not the puzzles' Lichess scale.
     */
    const results = useMemo(() => {
        const out: Partial<Record<TestKind, TestResult>> = {};
        for (const test of TESTS) {
            const responses = saved[test]?.responses;
            if (responses) {
                const scale = cohortScale(forgerRows[test]);
                const raw = estimate(responses, test);
                const solved = responses.filter((response) => response.solved).length;
                const floor = MIN_COHORT_RATING + POINTS_PER_SOLVE * solved;
                const onScale = (value: Estimate): Estimate => ({
                    rating: Math.max(floor, scale.rating(value.rating)),
                    sd: scale.sd(value.sd),
                });
                out[test] = {
                    estimate: {
                        overall: onScale(raw.overall),
                        areas: Object.fromEntries(
                            Object.entries(raw.areas).map(([area, value]) => [
                                area,
                                onScale(value),
                            ]),
                        ),
                    },
                    solved: responses.filter((response) => response.solved).length,
                    total: responses.length,
                };
            }
        }
        return out;
    }, [saved, forgerRows]);

    const hasResult = TESTS.some((test) => results[test]);

    /** The cohort rows on the same scale as the ratings. */
    const rows = useMemo(() => {
        if (!cohorts) {
            return undefined;
        }
        const byTest: Partial<Record<TestKind, CohortRow[]>> = {};
        for (const test of TESTS) {
            byTest[test] = rowsOnCohortScale(forgerRows[test] ?? []);
        }
        return { byTest, overall: rowsOnCohortScale(overallCohortRows(cohorts)) };
    }, [cohorts, forgerRows]);

    const onFinish = useCallback((test: TestKind, responses: AssessmentResponse[]) => {
        saveAssessment(test, { responses, finishedAt: new Date().toISOString() });
        submitTacticsRun(test, responses);
        const result = estimate(responses, test);
        trackEvent(EventType.TacticsTestFinish, {
            test,
            overall: result.overall.rating,
            solved: responses.filter((response) => response.solved).length,
        });
        setReviewIndex(undefined);
        setOpen(test);
        window.scrollTo({ top: 0 });
    }, []);

    const test = useAssessment({ onFinish });

    const onStart = (kind: TestKind) => {
        trackEvent(EventType.TacticsTestStart, { test: kind });
        void test.start(kind);
    };

    const onOpen = (kind: TestKind) => {
        setReviewIndex(undefined);
        setOpen(kind);
        window.scrollTo({ top: 0 });
    };

    const onHome = () => {
        setOpen(undefined);
        window.scrollTo({ top: 0 });
    };

    const onGuideUnlocked = saveGuideUnlocked;

    const openResult = open ? results[open] : undefined;
    const openResponses = open ? saved[open]?.responses : undefined;

    if (openResponses && reviewIndex !== undefined) {
        return (
            <>
                {hideSiteNavigation}
                <PuzzleReview
                    responses={openResponses}
                    initialIndex={reviewIndex}
                    onClose={() => {
                        setReviewIndex(undefined);
                        window.scrollTo({ top: 0 });
                    }}
                />
            </>
        );
    }

    if (test.phase === 'loading' || test.phase === 'playing') {
        return (
            <>
                {hideSiteNavigation}
                <TestScreen test={test} />
            </>
        );
    }

    // "Take the test" buttons further down: back to the boxes.
    const toTests = () => {
        if (open) {
            setOpen(undefined);
            setTimeout(scrollToTests, 0);
        } else {
            scrollToTests();
        }
    };
    /** The latest finished test, whose results hold the guide form. */
    const latest = TESTS.filter((kind) => saved[kind]).sort((a, b) =>
        (saved[b]?.finishedAt ?? '').localeCompare(saved[a]?.finishedAt ?? ''),
    )[0];

    return (
        <Box className='dark' sx={{ ...pageSx, ...pressSx }}>
            {hideSiteNavigation}
            <FloatingNav onTests={toTests} />
            {open && openResult && openResponses ? (
                <Results
                    test={open}
                    result={openResult.estimate}
                    responses={openResponses}
                    results={results}
                    cohortRows={rows?.byTest}
                    overallRows={rows?.overall}
                    guideUnlocked={guideUnlocked}
                    onGuideUnlocked={onGuideUnlocked}
                    onStart={onStart}
                    onOpen={onOpen}
                    onHome={onHome}
                    onReview={(index) => {
                        trackEvent(EventType.TacticsTestReview, { test: open });
                        setReviewIndex(index);
                    }}
                />
            ) : (
                <Hero
                    results={results}
                    cohortRows={rows?.byTest}
                    overallRows={rows?.overall}
                    onStart={onStart}
                    onOpen={onOpen}
                    loadFailed={test.loadFailed}
                />
            )}
            <ProofBand source='From the ChessDojo Training Plan' />
            <ForgerIntro onStart={toTests} />
            <ForgerFeatures />
            <ForgerHelps />
            <ForgerComparison />
            <HowItWorks />
            <GuideSection
                unlocked={guideUnlocked}
                finished={hasResult}
                onStart={toTests}
                onUnlock={() => latest && onOpen(latest)}
            />
            <DojoWeek copy={PROGRAM_WEEK} featured={FORGER_TASK} />
            <RatingMoves {...RATING_MOVES_COPY} />
            <Senseis />
            <Plans
                unlocked={false}
                copy={programPlans(hasResult)}
                onOfferClick={(plan, interval) =>
                    trackEvent(EventType.TacticsTestOfferClick, {
                        placement: 'plans',
                        tier: plan.offer.tier,
                        interval,
                    })
                }
            />
            <Box id={FAQ_ELEMENT_ID}>
                <Faq heading={FAQ_HEADING} items={FAQ} />
            </Box>
        </Box>
    );
}
