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
import { loadCohortRatings } from './assessment/cohorts';
import { AssessmentResponse, estimate } from './assessment/model';
import { FAQ, FAQ_HEADING, FORGER_TASK, PROGRAM_WEEK, programPlans } from './content';
import { GuideSection, HowItWorks } from './sections/Below';
import { ForgerComparison, ForgerFeatures, ForgerHelps, ForgerIntro } from './sections/Forger';
import { Hero } from './sections/Hero';
import { PuzzleReview } from './sections/PuzzleReview';
import { Results } from './sections/Results';
import { TestScreen } from './sections/TestScreen';
import {
    clearAssessment,
    saveAssessment,
    saveGuideUnlocked,
    useGuideUnlocked,
    useSavedAssessment,
} from './storage';
import { useAssessment } from './useAssessment';

/** The site navigation is dropped on this page, as on /rush: the page has one job. */
const hideSiteNavigation = (
    <GlobalStyles styles={{ '[data-testid="navbar"]': { display: 'none !important' } }} />
);

export function TacticsLandingPage() {
    // Saved in this browser, so a reload keeps the result.
    const finished = useSavedAssessment()?.responses;
    const guideUnlocked = useGuideUnlocked();
    const [cohorts, setCohorts] = useState<TacticsForgerCohortRatings[]>();
    /** The puzzle the review is open on, or undefined when it is closed. */
    const [reviewIndex, setReviewIndex] = useState<number>();

    useEffect(() => {
        rememberAttribution(window.location.search);
    }, []);

    const hasResult = !!finished;
    useEffect(() => {
        if (hasResult) {
            void loadCohortRatings().then(setCohorts);
        }
    }, [hasResult]);

    const onFinish = useCallback((responses: AssessmentResponse[]) => {
        saveAssessment({ responses, finishedAt: new Date().toISOString() });
        const result = estimate(responses);
        trackEvent(EventType.TacticsTestFinish, {
            overall: result.overall.rating,
            solved: responses.filter((response) => response.solved).length,
        });
        window.scrollTo({ top: 0 });
    }, []);

    const test = useAssessment({ onFinish });
    const result = useMemo(() => (finished ? estimate(finished) : undefined), [finished]);

    const onStart = () => {
        trackEvent(EventType.TacticsTestStart);
        void test.start();
    };

    const onRetake = () => {
        clearAssessment();
        onStart();
    };

    const onGuideUnlocked = saveGuideUnlocked;

    if (finished && reviewIndex !== undefined) {
        return (
            <>
                {hideSiteNavigation}
                <PuzzleReview
                    responses={finished}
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

    return (
        <Box className='dark' sx={{ ...pageSx, ...pressSx }}>
            {hideSiteNavigation}
            {result ? (
                <Results
                    result={result}
                    responses={finished ?? []}
                    cohorts={cohorts}
                    guideUnlocked={guideUnlocked}
                    onGuideUnlocked={onGuideUnlocked}
                    onRetake={onRetake}
                    onReview={(index) => {
                        trackEvent(EventType.TacticsTestReview);
                        setReviewIndex(index);
                    }}
                />
            ) : (
                <Hero onStart={onStart} loadFailed={test.loadFailed} />
            )}
            <ProofBand source='From the ChessDojo Training Plan' />
            <ForgerIntro onStart={onStart} />
            <ForgerFeatures />
            <ForgerHelps />
            <ForgerComparison />
            <HowItWorks />
            <GuideSection unlocked={guideUnlocked} finished={!!result} onStart={onStart} />
            <DojoWeek copy={PROGRAM_WEEK} featured={FORGER_TASK} />
            <RatingMoves />
            <Senseis />
            <Plans
                unlocked={false}
                copy={programPlans(!!result)}
                onOfferClick={(plan, interval) =>
                    trackEvent(EventType.TacticsTestOfferClick, {
                        placement: 'plans',
                        tier: plan.offer.tier,
                        interval,
                    })
                }
            />
            <Faq heading={FAQ_HEADING} items={FAQ} />
        </Box>
    );
}
