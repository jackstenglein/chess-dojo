'use client';

import { FocusEvent, useRef, useState } from 'react';
import { DISPLAY } from '../../content/hero';
import { HOW_IT_WORKS } from '../../content/howItWorks';
import { ANCHORS } from '../../content/shared';
import { CallScreen } from '../../display/Call';
import { Display, Fit } from '../../display/Display';
import { useHeroSequence } from '../../display/useHeroSequence';
import { clamp, range, useBannerGlide, useInView, useScrollProgress } from '../../motion';
import s from '../../page.module.css';
import { Section, SectionHeading, SectionProps, titleId } from '../../ui';
import { Callouts } from '../hero/Callouts';
import { useOpeningLayout } from '../hero/openingLayout';
import c from './howItWorks.module.css';
import { SCENE_H, SCENE_W, SCENES, StepScene } from './Scenes';

const STEPS = HOW_IT_WORKS.steps;

/** Scroll progress of the track: the display reframes, then each step gets an equal share. */
const REFRAME = { from: 0.03, to: 0.1 };
const FIRST_STEP = 0.1;
const STEP_SHARE = 0.18;
/** The display starts a little small and grows over this many pixels before it pins. */
const APPROACH = 260;
/**
 * Room a callout needs beside the display. Keep in step with the callout sizes in
 * hero.module.css and with --room in howItWorks.module.css, which sets the same start scale
 * before this script runs.
 */
const calloutRoom = (viewportWidth: number) => (viewportWidth < 1180 ? 176 : 236);

/**
 * Desktop with motion: one sticky stage carries the hero's display into How it works. It
 * grows as it reaches the top, reframes to the right, and its screen changes for each of the
 * five steps while the step text changes beside it.
 *
 * `titled` is false while the stacked steps are also in the page and carry the section's
 * title id.
 */
function PinnedStage({ titled }: { titled: boolean }) {
    const trackRef = useRef<HTMLDivElement>(null);
    const displayRef = useRef<HTMLDivElement>(null);
    const stepsRef = useRef<HTMLDivElement>(null);
    const [stageRef, inView] = useInView<HTMLDivElement>({ threshold: 0.1 });
    const { state, videoRef } = useHeroSequence(inView, false);
    const [step, setStep] = useState(-1);

    useScrollProgress(trackRef, ({ progress, enter, viewportHeight, viewportWidth }, track) => {
        const stage = stageRef.current;
        const display = displayRef.current;
        if (!stage || !display) {
            return;
        }
        const navHeight = parseFloat(getComputedStyle(stage).top) || 0;
        const displayWidth = display.offsetWidth || 1;
        const container = Math.min(1240, viewportWidth - 48);

        // Before it pins: callouts need room beside the display, so it starts no wider than that.
        const untilPinned = (1 - enter) * viewportHeight - navHeight;
        const approach = 1 - clamp(untilPinned / APPROACH);
        const start = Math.min(
            0.8,
            (viewportWidth - 2 * calloutRoom(viewportWidth)) / displayWidth,
        );
        const grow = range(approach, 0.15, 1);

        // Reframed, the display takes the room the step column leaves and drops to the middle.
        const reframe = range(progress, REFRAME.from, REFRAME.to);
        const stepsWidth = stepsRef.current?.offsetWidth ?? 400;
        const small = Math.min(0.9, (container - stepsWidth - 56) / displayWidth);
        const scale = start + (1 - start) * grow - (1 - small) * reframe;
        const shift = ((container - displayWidth * small) / 2) * reframe;
        const drop =
            Math.max(0, (stage.offsetHeight - display.offsetHeight * small) / 2 - 10) * reframe;

        track.style.setProperty('--scale', scale.toFixed(4));
        track.style.setProperty('--shift', `${shift.toFixed(1)}px`);
        track.style.setProperty('--drop', `${drop.toFixed(1)}px`);
        track.style.setProperty('--lines', (1 - range(approach, 0, 0.6)).toFixed(3));
        track.style.setProperty('--text', range(progress, 0.06, REFRAME.to).toFixed(3));

        const next =
            progress < FIRST_STEP
                ? -1
                : Math.min(STEPS.length - 1, Math.floor((progress - FIRST_STEP) / STEP_SHARE));
        setStep((old) => (old === next ? old : next));
    });

    /** A step in the list is also a way to get to it. */
    const goTo = (index: number) => {
        const track = trackRef.current;
        if (!track) {
            return;
        }
        const top = track.getBoundingClientRect().top + window.scrollY;
        const travel = track.offsetHeight - window.innerHeight;
        window.scrollTo({
            top: top + travel * (FIRST_STEP + STEP_SHARE * index + 0.04),
            behavior: 'smooth',
        });
    };
    /** Tabbing to a step the page has not reached yet brings it on screen. */
    const onFocus = (index: number) => (event: FocusEvent<HTMLButtonElement>) => {
        if (index !== step && event.currentTarget.matches(':focus-visible')) {
            goTo(index);
        }
    };

    return (
        <div ref={trackRef} className={c.track}>
            <div ref={stageRef} className={c.sticky}>
                <div ref={stepsRef} className={c.steps} data-live={step >= 0}>
                    <h2
                        id={titled ? titleId(ANCHORS.howItWorks) : undefined}
                        className={`${s.h2} ${c.h2}`}
                    >
                        {HOW_IT_WORKS.headline}
                    </h2>
                    <ol>
                        {STEPS.map((item, index) => (
                            <li key={item.key} data-active={step === index}>
                                <button
                                    type='button'
                                    aria-current={step === index ? 'step' : undefined}
                                    onClick={() => goTo(index)}
                                    onFocus={onFocus(index)}
                                >
                                    <span className={s.stepNumber}>{index + 1}</span>
                                    <span className={c.stepText}>
                                        <span className={c.stepTitle}>{item.title}</span>
                                        <span className={c.stepBody}>
                                            <span>{item.body}</span>
                                        </span>
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ol>
                </div>
                <div className={c.scaler}>
                    <div ref={displayRef} className={c.arrive}>
                        <Display label={DISPLAY.alt} overlay={<Callouts shown={state.lines} />}>
                            <div className={c.layer} data-show={step < 0}>
                                <Fit width={1280} height={800}>
                                    <CallScreen state={state} videoRef={videoRef} />
                                </Fit>
                            </div>
                            {SCENES.map((Scene, index) => (
                                <div
                                    key={STEPS[index].key}
                                    className={c.layer}
                                    data-show={step === index}
                                >
                                    <Fit width={SCENE_W} height={SCENE_H}>
                                        <Scene on={step === index} />
                                    </Fit>
                                </div>
                            ))}
                        </Display>
                    </div>
                </div>
            </div>
        </div>
    );
}

/** Phones, narrow or short screens and reduced motion: every step has its text and its scene. */
function Stacked({ still }: { still: boolean }) {
    return (
        <>
            <SectionHeading id={ANCHORS.howItWorks} title={HOW_IT_WORKS.headline} />
            <ol className={c.stackSteps}>
                {STEPS.map((item, index) => (
                    <li key={item.key}>
                        <div className={c.stackText}>
                            <span className={s.stepNumber}>{index + 1}</span>
                            <h3 className={s.h3}>{item.title}</h3>
                            <p className={s.body}>{item.body}</p>
                        </div>
                        <StepScene index={index} still={still} />
                    </li>
                ))}
            </ol>
        </>
    );
}

/**
 * How it works: one week on a review team, in five steps, each with a scene of example UI.
 *
 * Until the page knows the screen (`pending`), the pinned stage and the stacked steps are
 * both in the page and CSS shows the one that fits, with the same queries as
 * `useOpeningLayout`. Nothing swaps afterwards: the one that was showing stays.
 */
export function HowItWorks({ ground }: SectionProps) {
    const { layout, reduced } = useOpeningLayout();
    const pending = layout === 'pending';
    const pinned = layout === 'pinned';
    useBannerGlide(ANCHORS.howItWorks);

    return (
        <Section id={ANCHORS.howItWorks} ground={ground} bare>
            {(pending || pinned) && (
                <div className={c.pinnedOnly}>
                    <PinnedStage titled={pinned} />
                </div>
            )}
            {(pending || !pinned) && (
                <div className={c.stackedOnly}>
                    <div className={s.container}>
                        <Stacked still={reduced} />
                    </div>
                </div>
            )}
        </Section>
    );
}
