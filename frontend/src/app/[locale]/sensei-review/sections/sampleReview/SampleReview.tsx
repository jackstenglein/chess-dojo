'use client';

import { Link } from '@/components/navigation/Link';
import { Button } from '@mui/material';
import { CSSProperties, RefObject, SyntheticEvent, useEffect, useRef, useState } from 'react';
import { SAMPLE_REVIEW } from '../../content/sampleReview';
import { ANCHORS, WATCH_CTA } from '../../content/shared';
import { CallScreen } from '../../display/Call';
import { Fit } from '../../display/Display';
import { CAPTION_LINES, PLY_BEFORE_MISTAKE } from '../../display/game';
import { IconPlay } from '../../display/icons';
import { CallState } from '../../display/useHeroSequence';
import { clamp, DUR, useReveal } from '../../motion';
import { accent, kindVar } from '../../palette';
import { Section, SectionHeading, SectionProps } from '../../ui';
import { useSampleGate } from './sampleGate';
import { toSeconds, useSamplePlayer } from './samplePlayer';
import c from './sampleReview.module.css';

const GATE_TITLE_ID = 'sample-gate-title';
const EMAIL_ID = 'sample-gate-email';
const EMAIL_ERROR_ID = 'sample-gate-email-error';
const CHAPTERS_ID = 'sample-chapters-title';

const TOTAL = toSeconds(SAMPLE_REVIEW.length);
/** Each chapter with where it starts and ends, in seconds. The last one runs to the end. */
const CHAPTERS = SAMPLE_REVIEW.chapters.map((chapter, index, all) => ({
    ...chapter,
    from: toSeconds(chapter.at),
    to: index + 1 < all.length ? toSeconds(all[index + 1].at) : TOTAL,
}));

/**
 * The call a moment before the hero's ends: 19.Nh5 is on the board, the mistake is still to
 * come, and the caption is Jesse's line just before it: a whole sentence, not a broken one.
 */
const STILL: CallState = {
    power: true,
    call: true,
    ply: PLY_BEFORE_MISTAKE,
    mark: false,
    lines: 0,
    caption: CAPTION_LINES[1].text,
};

/**
 * What the frame shows before the video: the rebuilt review call from the hero, standing
 * still. It is the same picture, so it names nobody and shows no face but the sensei's.
 */
function Still() {
    return (
        <div className={c.still} aria-hidden>
            <Fit width={1280} height={800}>
                <CallScreen state={STILL} live={false} />
            </Fit>
        </div>
    );
}

/** The email gate, drawn inside the frame where the video will play. Email only. */
function Gate({ emailRef }: { emailRef: RefObject<HTMLInputElement | null> }) {
    const { busy, invalid, submitEmail } = useSampleGate();
    const [email, setEmail] = useState('');
    const { gate } = SAMPLE_REVIEW;
    const [beforeLink, afterLink] = gate.privacy.split(gate.privacyLink);

    // The page may still be scrolling here from the hero, so focus must not jump the scroll.
    useEffect(() => emailRef.current?.focus({ preventScroll: true }), [emailRef]);

    const onSubmit = (event: SyntheticEvent) => {
        event.preventDefault();
        submitEmail(email);
    };

    return (
        <form className={c.gate} noValidate aria-labelledby={GATE_TITLE_ID} onSubmit={onSubmit}>
            <h3 id={GATE_TITLE_ID} className={c.gateTitle}>
                {gate.title}
            </h3>
            <p className={c.gateHelper}>{gate.helper}</p>
            <div className={c.gateRow}>
                <div className={c.field}>
                    <label htmlFor={EMAIL_ID}>{gate.label}</label>
                    <input
                        ref={emailRef}
                        id={EMAIL_ID}
                        type='email'
                        name='email'
                        autoComplete='email'
                        inputMode='email'
                        placeholder={gate.placeholder}
                        required
                        value={email}
                        aria-invalid={invalid || undefined}
                        aria-describedby={invalid ? EMAIL_ERROR_ID : undefined}
                        onChange={(event) => setEmail(event.target.value)}
                    />
                    {invalid && (
                        <p id={EMAIL_ERROR_ID} className={c.gateError} role='alert'>
                            {gate.error}
                        </p>
                    )}
                </div>
                <Button
                    type='submit'
                    variant='contained'
                    color='dojoOrange'
                    size='large'
                    disabled={busy}
                    aria-busy={busy || undefined}
                    sx={{
                        flex: 'none',
                        fontWeight: 600,
                        fontSize: '1.15rem',
                        minHeight: 52,
                        px: 4,
                        transition:
                            'transform var(--d-press) var(--ease-out), background-color 150ms var(--ease-out)',
                        '&:active': { transform: 'scale(0.96)' },
                    }}
                >
                    {gate.button}
                </Button>
            </div>
            <p className={c.gateFine}>
                {beforeLink}
                <Link href={gate.privacyHref} target='_blank' rel='noopener'>
                    {gate.privacyLink}
                </Link>
                {afterLink}
            </p>
        </form>
    );
}

/**
 * Sample review: one frame that is first a still with a play button, then the email gate,
 * then the video. Beside it, the chapters on a line that fills as the video plays. The frame's
 * edge, the chapter dots and the line are in the sensei call's colour: the clip is one.
 */
export function SampleReview({ ground }: SectionProps) {
    const { phase, start, play } = useSampleGate();
    const playing = phase === 'playing';
    const player = useSamplePlayer(playing, start);
    /** The frame comes into focus; the chapters arrive one by one and their line is drawn. */
    const stage = useReveal<HTMLDivElement>({ style: 'focus', duration: DUR.show, threshold: 0.3 });
    const list = useReveal<HTMLDivElement>({ threshold: 0.25 });
    const emailRef = useRef<HTMLInputElement>(null);
    const frame = player.frame;
    /** The playback position in seconds; before the video is on the page, before any chapter. */
    const now = player.time ?? -1;

    // The play button and the gate leave the page when the video arrives: hand focus on.
    const frameRef = frame?.ref;
    useEffect(() => frameRef?.current?.focus({ preventScroll: true }), [frameRef]);

    const onChapter = (at: number) => {
        if (playing) {
            player.seek(at);
            return;
        }
        play(at);
        emailRef.current?.focus({ preventScroll: true });
    };

    return (
        <Section id={ANCHORS.sampleReview} ground={ground}>
            <SectionHeading
                id={ANCHORS.sampleReview}
                title={SAMPLE_REVIEW.headline}
                intro={SAMPLE_REVIEW.sentence}
            />
            <div className={c.layout} style={accent(kindVar('sensei'))}>
                <div ref={stage} className={c.stage}>
                    <div className={c.frame} data-phase={phase} data-chunk>
                        {frame ? (
                            <iframe
                                {...frame}
                                className={c.video}
                                title={SAMPLE_REVIEW.videoTitle}
                                allow='accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen'
                                allowFullScreen
                            />
                        ) : (
                            <>
                                <Still />
                                {phase === 'gate' ? (
                                    <Gate emailRef={emailRef} />
                                ) : (
                                    <button
                                        type='button'
                                        className={c.poster}
                                        onClick={() => play()}
                                    >
                                        <i aria-hidden>
                                            <IconPlay />
                                        </i>
                                        <span className={c.posterLabel}>
                                            <span>{WATCH_CTA}</span>
                                            <span className={c.length}>{SAMPLE_REVIEW.length}</span>
                                        </span>
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                </div>

                <div ref={list} className={c.chapters}>
                    <div className={c.chaptersHead} data-chunk>
                        <h3 id={CHAPTERS_ID}>{SAMPLE_REVIEW.chaptersHeading}</h3>
                        <span className={c.length}>{SAMPLE_REVIEW.length}</span>
                    </div>
                    <ol aria-labelledby={CHAPTERS_ID}>
                        {CHAPTERS.map((chapter) => {
                            const reached = now >= chapter.from;
                            const current = reached && now < chapter.to;
                            const filled = clamp(
                                (now - chapter.from) / (chapter.to - chapter.from),
                            );
                            return (
                                <li
                                    key={chapter.at}
                                    data-chunk
                                    data-reached={reached}
                                    style={{ '--fill': filled } as CSSProperties}
                                >
                                    <button
                                        type='button'
                                        aria-current={current || undefined}
                                        onClick={() => onChapter(chapter.from)}
                                    >
                                        <span className={c.chapterAt}>{chapter.at}</span>
                                        <span className={c.chapterLabel}>{chapter.label}</span>
                                    </button>
                                </li>
                            );
                        })}
                    </ol>
                </div>
            </div>
        </Section>
    );
}
