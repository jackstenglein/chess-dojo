'use client';

// Sample review (ticket 07): a broadcast-style card with the video frame, the chapter list and
// the email gate. Presentational only; SampleReviewGate owns the state and the lead request.

import { motion } from 'motion/react';
import { SyntheticEvent, useState } from 'react';
import { SAMPLE_ELEMENT_ID, SAMPLE_REVIEW } from '../content';
import type { GateState } from '../sampleGate';
import { toSeconds } from '../sampleGate';
import {
    Arrow,
    CONDENSED,
    CREAM_DIM,
    DISPLAY,
    INK,
    NEWSPRINT,
    ORANGE,
    PlayTriangle,
    PUNCH,
    STOCK_BLACK,
    useStill,
} from './fightCard';

const css = `
.fc-sr { padding:44px 0 52px; }
.fc-sr-head { border-top:3px solid ${INK}; padding-top:3px; }
.fc-sr-kicker { margin:0; padding-top:10px; border-top:1px solid ${INK}; font-family:${CONDENSED}; font-weight:600; font-size:15px; letter-spacing:.14em; text-transform:uppercase; }
.fc-sr-h2 { margin:8px 0 0; font-family:${DISPLAY}; font-weight:400; text-transform:uppercase; font-size:56px; line-height:.88; letter-spacing:-.005em; display:flex; flex-direction:column; }
.fc-sr-sub { margin:16px 0 0; font-size:18px; line-height:1.55; color:#2A1C10; max-width:36em; }
.fc-sr-bill { display:flex; flex-wrap:wrap; align-items:center; gap:6px 14px; margin:18px 0 0; padding:9px 0; list-style:none; border-top:1px solid ${INK}; border-bottom:3px solid ${INK}; font-family:${CONDENSED}; font-weight:600; font-size:14px; letter-spacing:.14em; text-transform:uppercase; }
.fc-sr-bill li { display:inline-flex; align-items:center; gap:14px; }
.fc-sr-bill li + li:before { content:''; width:7px; height:7px; background:currentColor; transform:rotate(45deg); }

.fc-sr-card { position:relative; margin-top:26px; background:${STOCK_BLACK}; color:${NEWSPRINT}; border:3px solid ${INK}; }
.fc-sr-bar { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:9px 12px; border-bottom:1px solid rgba(242,233,216,.28); font-family:${CONDENSED}; font-weight:600; font-size:13px; letter-spacing:.14em; text-transform:uppercase; color:${CREAM_DIM}; }
.fc-sr-rec { display:inline-flex; align-items:center; gap:8px; color:${NEWSPRINT}; }
.fc-sr-rec:before { content:''; width:9px; height:9px; border-radius:50%; background:${ORANGE}; }
.fc-sr-grid { display:grid; grid-template-columns:1fr; }
.fc-sr-main { min-width:0; }
.fc-sr-frame { position:relative; aspect-ratio:16 / 9; background:#0B0907; overflow:hidden; }
.fc-sr-frame iframe { position:absolute; inset:0; width:100%; height:100%; border:0; }
.fc-sr-poster { position:absolute; inset:0; width:100%; padding:0; border:0; cursor:pointer; background:transparent; color:${NEWSPRINT}; font:inherit; text-align:left; }
.fc-sr-poster .ghost { position:absolute; right:-.04em; bottom:-.16em; font-family:${DISPLAY}; font-size:min(34vw, 300px); line-height:1; color:rgba(242,233,216,.07); letter-spacing:-.02em; }
.fc-sr-poster .lines { position:absolute; inset:0; background:repeating-linear-gradient(0deg, rgba(242,233,216,.035) 0 1px, transparent 1px 4px); }
.fc-sr-poster .title { position:absolute; left:14px; top:12px; display:flex; flex-direction:column; font-family:${DISPLAY}; text-transform:uppercase; font-size:min(9vw, 64px); line-height:.9; }
.fc-sr-poster .title span:last-child { color:${ORANGE}; }
.fc-sr-play { position:absolute; left:50%; top:54%; width:72px; height:72px; margin:-36px 0 0 -36px; border-radius:50%; display:grid; place-items:center; background:${ORANGE}; color:${INK}; box-shadow:0 0 0 4px ${STOCK_BLACK}, 0 0 0 6px ${ORANGE}; transition:transform .25s cubic-bezier(.16,1,.3,1); }
.fc-sr-play svg { width:24px; height:28px; margin-left:5px; }
.fc-sr-poster:hover .fc-sr-play { transform:scale(1.08); }
.fc-sr-third { display:flex; align-items:stretch; border-top:3px solid ${ORANGE}; }
.fc-sr-third .who { background:${ORANGE}; color:${INK}; padding:7px 12px; font-family:${DISPLAY}; font-size:22px; line-height:1.05; text-transform:uppercase; }
.fc-sr-third .what { display:flex; align-items:center; padding:7px 12px; font-family:${CONDENSED}; font-weight:600; font-size:14px; letter-spacing:.12em; text-transform:uppercase; color:${CREAM_DIM}; }

.fc-sr-gate { padding:18px 14px 20px; border-top:1px solid rgba(242,233,216,.28); }
.fc-sr-gate h3 { margin:0; font-family:${CONDENSED}; font-weight:600; font-size:26px; line-height:1.05; text-transform:uppercase; letter-spacing:.01em; }
.fc-sr-gate p { margin:8px 0 0; font-size:18px; line-height:1.5; color:${CREAM_DIM}; }
.fc-sr-form { display:flex; flex-direction:column; gap:10px; margin-top:14px; }
.fc-sr-form label { font-family:${CONDENSED}; font-weight:600; font-size:14px; letter-spacing:.14em; text-transform:uppercase; }
.fc-sr-form input { min-height:56px; padding:0 14px; border:2px solid ${NEWSPRINT}; border-radius:0; background:${NEWSPRINT}; color:${INK}; font-size:18px; font-family:inherit; }
.fc-sr-form input[aria-invalid='true'] { border-color:${ORANGE}; }
.fc-sr-err { margin:0; font-family:${CONDENSED}; font-weight:600; font-size:16px; letter-spacing:.04em; color:${ORANGE}; }
.fc-sr-form .field { display:flex; flex-direction:column; gap:8px; }
.fc-sr-form .fc-btn { width:100%; background:${ORANGE}; color:${INK}; }
.fc-sr-form .fc-btn:hover { background:${NEWSPRINT}; color:${INK}; }
.fc-sr-fine { margin:0; font-size:15px; color:${CREAM_DIM}; }
.fc-sr-fine a { color:inherit; }

.fc-sr-chapters { margin:0; padding:6px 14px 14px; }
.fc-sr-chapters h3 { margin:12px 0 4px; font-family:${CONDENSED}; font-weight:600; font-size:14px; letter-spacing:.14em; text-transform:uppercase; color:${CREAM_DIM}; }
.fc-sr-ch { display:grid; grid-template-columns:62px 1fr 18px; align-items:center; gap:10px; width:100%; min-height:48px; padding:8px 0; border:0; border-bottom:1px solid rgba(242,233,216,.22); background:transparent; color:${NEWSPRINT}; cursor:pointer; text-align:left; font:inherit; }
.fc-sr-ch .t { font-family:${CONDENSED}; font-weight:600; font-size:17px; letter-spacing:.06em; color:${ORANGE}; font-variant-numeric:tabular-nums; }
.fc-sr-ch .n { font-family:${CONDENSED}; font-weight:600; font-size:19px; line-height:1.15; text-transform:uppercase; letter-spacing:.02em; }
.fc-sr-ch svg { width:10px; height:12px; opacity:.55; transition:transform .25s cubic-bezier(.16,1,.3,1), opacity .2s; }
.fc-sr-ch:hover svg { opacity:1; transform:translateX(3px); }
.fc-sr-ch:hover .n { color:${ORANGE}; }
.fc-sr-ch[aria-current='true'] .n { color:${ORANGE}; }

@media (min-width: 900px) {
  .fc-sr { padding:72px 0 84px; }
  .fc-sr-top { display:grid; grid-template-columns:minmax(0,1.3fr) minmax(0,1fr); gap:40px; align-items:end; }
  .fc-sr-h2 { font-size:104px; }
  .fc-sr-sub { margin:0; }
  .fc-sr-bill { font-size:16px; gap:8px 22px; }
  .fc-sr-bill li { gap:22px; }
  .fc-sr-card { margin-top:34px; }
  .fc-sr-bar { padding:11px 18px; font-size:14px; }
  .fc-sr-grid { grid-template-columns:minmax(0,2.15fr) minmax(0,1fr); }
  .fc-sr-chapters { padding:8px 22px 18px; border-left:1px solid rgba(242,233,216,.28); }
  .fc-sr-play { width:112px; height:112px; margin:-56px 0 0 -56px; }
  .fc-sr-play svg { width:34px; height:40px; margin-left:8px; }
  .fc-sr-poster .title { left:26px; top:22px; }
  .fc-sr-third .who { font-size:30px; padding:9px 18px; }
  .fc-sr-third .what { font-size:15px; padding:9px 18px; }
  .fc-sr-gate { padding:24px 26px 26px; }
  .fc-sr-gate h3 { font-size:32px; }
  .fc-sr-form { flex-direction:row; flex-wrap:wrap; align-items:flex-end; }
  .fc-sr-form .field { flex:1 1 260px; }
  .fc-sr-form .fc-btn { width:auto; }
  .fc-sr-form .fc-sr-err, .fc-sr-form .fc-sr-fine { flex-basis:100%; }
}
`;

export function SampleReview({
    playing,
    start,
    gate,
    onPlay,
    onSubmitEmail,
}: {
    playing: boolean;
    /** Where the video starts, in seconds. */
    start: number;
    gate: GateState;
    onPlay: (at?: number) => void;
    onSubmitEmail: (email: string) => void;
}) {
    const reduce = useStill();
    const [email, setEmail] = useState('');
    const { gate: copy, chapters } = SAMPLE_REVIEW;
    const src =
        `https://www.youtube-nocookie.com/embed/${SAMPLE_REVIEW.youtubeId}` +
        `?autoplay=1&rel=0&modestbranding=1${start > 0 ? `&start=${start}` : ''}`;

    const onSubmit = (event: SyntheticEvent) => {
        event.preventDefault();
        onSubmitEmail(email);
    };

    const enter = (delay: number) =>
        ({
            initial: reduce ? false : { opacity: 0, x: -36, skewX: -8 },
            whileInView: { opacity: 1, x: 0, skewX: 0 },
            viewport: { once: true, margin: '-10% 0px' },
            transition: { duration: 0.55, ease: PUNCH, delay },
        }) as const;

    return (
        <section
            id={SAMPLE_ELEMENT_ID}
            className='fc-news fc-sr'
            aria-labelledby='fc-sr-title'
            style={{ scrollMarginTop: 64 }}
        >
            <style>{css}</style>
            <div className='fc-wrap'>
                <div className='fc-sr-head'>
                    <p className='fc-sr-kicker'>{SAMPLE_REVIEW.kicker}</p>
                    <div className='fc-sr-top'>
                        <motion.h2 id='fc-sr-title' className='fc-sr-h2' {...enter(0)}>
                            {SAMPLE_REVIEW.headline.map((line) => (
                                <span key={line}>{line}</span>
                            ))}
                        </motion.h2>
                        <p className='fc-sr-sub'>{SAMPLE_REVIEW.sub}</p>
                    </div>
                    <ul className='fc-sr-bill' aria-label='About this review'>
                        {SAMPLE_REVIEW.billing.map((item) => (
                            <li key={item}>{item}</li>
                        ))}
                    </ul>
                </div>

                <motion.div
                    className='fc-sr-card'
                    initial={reduce ? false : { opacity: 0, y: 40, scale: 1.03 }}
                    whileInView={{ opacity: 1, y: 0, scale: 1 }}
                    viewport={{ once: true, margin: '-10% 0px' }}
                    transition={{ duration: 0.55, ease: PUNCH }}
                >
                    <div className='fc-sr-bar' aria-hidden>
                        <span className='fc-sr-rec'>Review call · Recorded</span>
                        <span>{SAMPLE_REVIEW.length}</span>
                    </div>

                    <div className='fc-sr-grid'>
                        <div className='fc-sr-main'>
                            <div className='fc-sr-frame'>
                                {playing ? (
                                    <iframe
                                        key={start}
                                        src={src}
                                        title={SAMPLE_REVIEW.title}
                                        allow='accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen'
                                        allowFullScreen
                                    />
                                ) : (
                                    <button
                                        type='button'
                                        className='fc-sr-poster'
                                        aria-label={`Play the full review, ${SAMPLE_REVIEW.length}`}
                                        onClick={() => onPlay(start)}
                                    >
                                        <span className='lines' aria-hidden />
                                        <span className='ghost' aria-hidden>
                                            {SAMPLE_REVIEW.length}
                                        </span>
                                        <span className='title' aria-hidden>
                                            <span>Full</span>
                                            <span>review</span>
                                        </span>
                                        <span className='fc-sr-play' aria-hidden>
                                            <PlayTriangle />
                                        </span>
                                    </button>
                                )}
                            </div>
                            <div className='fc-sr-third'>
                                <span className='who'>{SAMPLE_REVIEW.sensei}</span>
                                <span className='what'>Sensei review</span>
                            </div>

                            {gate.open && !playing && (
                                <div className='fc-sr-gate'>
                                    <h3 id='fc-sr-gate-title'>{copy.title}</h3>
                                    <p>{copy.body}</p>
                                    <form
                                        className='fc-sr-form'
                                        noValidate
                                        aria-labelledby='fc-sr-gate-title'
                                        onSubmit={onSubmit}
                                    >
                                        <div className='field'>
                                            <label htmlFor='fc-sr-email'>{copy.label}</label>
                                            <input
                                                id='fc-sr-email'
                                                type='email'
                                                name='email'
                                                autoComplete='email'
                                                inputMode='email'
                                                required
                                                autoFocus
                                                value={email}
                                                aria-invalid={gate.error ? true : undefined}
                                                aria-describedby={
                                                    gate.error ? 'fc-sr-email-error' : undefined
                                                }
                                                onChange={(event) => setEmail(event.target.value)}
                                            />
                                        </div>
                                        <button
                                            type='submit'
                                            className='fc-btn'
                                            disabled={gate.busy}
                                            aria-busy={gate.busy || undefined}
                                        >
                                            {copy.submit}
                                            <Arrow />
                                        </button>
                                        {gate.error && (
                                            <p
                                                id='fc-sr-email-error'
                                                className='fc-sr-err'
                                                role='alert'
                                            >
                                                {copy.invalid}
                                            </p>
                                        )}
                                        <p className='fc-sr-fine'>
                                            <a href='/privacy-policy' target='_blank'>
                                                {copy.privacy}
                                            </a>
                                            .
                                        </p>
                                    </form>
                                </div>
                            )}
                        </div>

                        <div className='fc-sr-chapters'>
                            <h3 id='fc-sr-ch-title'>{SAMPLE_REVIEW.chaptersTitle}</h3>
                            <ol
                                aria-labelledby='fc-sr-ch-title'
                                style={{ margin: 0, padding: 0, listStyle: 'none' }}
                            >
                                {chapters.map((chapter, i) => {
                                    const at = toSeconds(chapter.at);
                                    return (
                                        <motion.li key={chapter.at} {...enter(0.08 + i * 0.05)}>
                                            <button
                                                type='button'
                                                className='fc-sr-ch'
                                                aria-label={`Play from ${chapter.at}, ${chapter.title}`}
                                                aria-current={
                                                    playing && start === at ? true : undefined
                                                }
                                                onClick={() => onPlay(at)}
                                            >
                                                <span className='t'>{chapter.at}</span>
                                                <span className='n'>{chapter.title}</span>
                                                <PlayTriangle />
                                            </button>
                                        </motion.li>
                                    );
                                })}
                            </ol>
                        </div>
                    </div>
                </motion.div>
            </div>
        </section>
    );
}
