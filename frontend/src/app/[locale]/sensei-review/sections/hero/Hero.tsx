'use client';

import { CSSProperties } from 'react';
import { DISPLAY, HERO } from '../../content/hero';
import { ANCHORS } from '../../content/shared';
import { CallCrop, CallScreen } from '../../display/Call';
import { Display, Fit } from '../../display/Display';
import { useHeroSequence } from '../../display/useHeroSequence';
import { useBannerGlide, useInView } from '../../motion';
import s from '../../page.module.css';
import { JoinButton, Section, SectionProps, titleId, WatchButton } from '../../ui';
import { Callouts, LinesList } from './Callouts';
import h from './hero.module.css';
import { useOpeningLayout } from './openingLayout';

/** Its place in the entrance: the eyebrow is 0, the display comes last. */
const enter = (index: number) => ({ '--i': index }) as CSSProperties;

/** The H1 in Anton, with the key phrase in orange over a hand-drawn stroke, as on /class. */
function Title() {
    return (
        <h1 id={titleId(ANCHORS.hero)} className={`${s.h1} ${h.h1} ${h.enter}`} style={enter(1)}>
            {HERO.h1.before}{' '}
            <span className={h.key}>
                {HERO.h1.key}
                <svg viewBox='0 0 600 22' preserveAspectRatio='none' aria-hidden>
                    <path
                        d='M4 15 C 120 5, 260 3, 330 7 S 520 12, 596 6'
                        pathLength={1}
                        vectorEffect='non-scaling-stroke'
                    />
                </svg>
            </span>
            {HERO.h1.after}
        </h1>
    );
}

/**
 * The display where nothing is pinned: tablets, short screens, phones and reduced motion.
 * `reduced` is undefined until the page knows; the call then waits on its poster frame.
 */
function HeroDisplay({
    phone,
    reduced,
    className,
}: {
    phone: boolean;
    reduced: boolean | undefined;
    className: string;
}) {
    const [viewRef, inView] = useInView<HTMLDivElement>({ threshold: 0.15 });
    const { state, videoRef } = useHeroSequence(inView, reduced);
    const live = reduced !== true;

    return (
        <div ref={viewRef} className={`${h.stage} ${className}`}>
            {phone ? (
                <>
                    <CallCrop state={state} videoRef={videoRef} live={live} label={DISPLAY.alt} />
                    <LinesList shown={state.lines} />
                </>
            ) : (
                <>
                    <Display
                        label={DISPLAY.alt}
                        className={h.display}
                        overlay={<Callouts shown={state.lines} className={h.calloutsWide} />}
                    >
                        <Fit width={1280} height={800}>
                            <CallScreen state={state} videoRef={videoRef} live={live} />
                        </Fit>
                    </Display>
                    <LinesList shown={state.lines} className={h.linesBelow} />
                </>
            )}
        </div>
    );
}

/**
 * Hero: centred text and the display, arriving as one sequence that starts with the first
 * paint and waits for no script. Where the track is pinned, the display is drawn by How it
 * works, right below this section.
 *
 * Until the page knows the screen (`pending`), both displays are in the page and CSS shows
 * the one that fits, with the same queries as `useOpeningLayout`. Nothing swaps afterwards:
 * the display that was showing stays, and the other one is dropped.
 */
export function Hero({ ground }: SectionProps) {
    const { layout, reduced } = useOpeningLayout();
    const pending = layout === 'pending';
    useBannerGlide(ANCHORS.hero);

    return (
        <Section id={ANCHORS.hero} ground={ground} bare className={h.hero}>
            <div className={h.text}>
                <p className={`${s.eyebrow} ${h.enter}`} style={enter(0)}>
                    {HERO.eyebrow}
                </p>
                <Title />
                <p className={`${s.lede} ${h.lede} ${h.enter}`} style={enter(2)}>
                    {HERO.sentence}
                </p>
                <div
                    className={`${s.actions} ${h.actions} ${h.enter}`}
                    style={enter(3)}
                    data-align='center'
                >
                    <JoinButton location='hero' />
                    <WatchButton location='hero' />
                </div>
                <p className={`${h.proof} ${h.enter}`} style={enter(4)}>
                    {HERO.proof}
                </p>
            </div>
            {(pending || layout === 'phone') && (
                <HeroDisplay
                    phone
                    reduced={pending ? undefined : reduced}
                    className={h.phoneOnly}
                />
            )}
            {(pending || layout === 'stacked') && (
                <HeroDisplay
                    phone={false}
                    reduced={pending ? undefined : reduced}
                    className={h.stackedOnly}
                />
            )}
        </Section>
    );
}
