'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { AuthStatus, useAuth } from '@/auth/Auth';
import { formatTime } from '@/database/requirement';
import { formatRatingSystem } from '@/database/user';
import { useRouter } from '@/hooks/useRouter';
import { Close } from '@mui/icons-material';
import { Box, Button, Stack } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import {
    CSSProperties,
    KeyboardEvent,
    useEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import {
    SlideActions,
    slideAnnouncement,
    SlideLabels,
    storyKeyframesSx,
    StorySlideView,
} from './StorySlideView';
import { SummarySlide } from './SummarySlide';
import { buildStory, DataSlideId, StoryLabels, StorySlide, StyleId } from './share/buildStory';
import { POSTMORTEM_CARD_FOOTER, YearReviewCardSource } from './share/cardModel';
import { MomentUserSource } from './share/moments';
import { shouldAutoAdvance, stepStory } from './share/storyPlayback';
import { DOJO } from './wrapped/tokens';
import { BODY_FAMILY, bodySx } from './wrapped/type';

const ENTRY_SOURCES = ['navbar', 'profile_banner', 'badge', 'postmortem', 'direct'] as const;
export type WrappedEntrySource = (typeof ENTRY_SOURCES)[number];

export function wrappedEntrySource(value: string | null): WrappedEntrySource {
    if (value && (ENTRY_SOURCES as readonly string[]).includes(value)) {
        return value as WrappedEntrySource;
    }
    return 'direct';
}

function useReducedMotion(): boolean {
    return useSyncExternalStore(
        (onChange) => {
            const media = window.matchMedia('(prefers-reduced-motion: reduce)');
            media.addEventListener('change', onChange);
            return () => media.removeEventListener('change', onChange);
        },
        () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        () => false,
    );
}

/** How long a slide stays before the story moves on by itself. */
const SLIDE_MS = 6000;

/**
 * Slides without the web address at their foot: the cover and the summary carry the logo, blue
 * takes no small text, and the runner's disc covers the foot of the clock slide.
 */
const FOOTLESS: ReadonlySet<StorySlide['id']> = new Set(['cover', 'time', 'clock', 'summary']);

/** The space between two segments of the progress bar. */
const SEGMENT_GAP = 4;

/** Cuts a bar into one segment a slide. */
function segmentMask(count: number): string {
    const step = `calc((100% + ${SEGMENT_GAP}px) / ${count})`;
    const cut = `calc((100% + ${SEGMENT_GAP}px) / ${count} - ${SEGMENT_GAP}px)`;
    return `repeating-linear-gradient(90deg, #000 0, #000 ${cut}, transparent ${cut}, transparent ${step})`;
}

/** How much of the progress bar stays covered, from the right, once `shown` slides are done. */
function coveredAfter(shown: number, count: number, withGap: boolean): string {
    if (shown >= count) {
        return '0px';
    }
    const done = `${shown} * (100% + ${SEGMENT_GAP}px) / ${count}`;
    return withGap ? `calc(100% - ${done})` : `calc(100% - ${done} + ${SEGMENT_GAP}px)`;
}

type WrappedTranslator = ReturnType<typeof useTranslations<'wrapped'>>;

function styleTitle(t: WrappedTranslator, id: StyleId): string {
    switch (id) {
        case 'tactician':
            return t('style.tacticianTitle');
        case 'endgame':
            return t('style.endgameTitle');
        case 'analyst':
            return t('style.analystTitle');
        case 'strategist':
            return t('style.strategistTitle');
        case 'theoretician':
            return t('style.theoreticianTitle');
        case 'allRounder':
            return t('style.allRounderTitle');
    }
}

function styleLine(
    t: WrappedTranslator,
    id: StyleId,
    percent: number,
    name: string,
    visitor: boolean,
): string {
    const values = { percent, name };
    if (visitor) {
        switch (id) {
            case 'tactician':
                return t('style.tacticianVisitor', values);
            case 'endgame':
                return t('style.endgameVisitor', values);
            case 'analyst':
                return t('style.analystVisitor', values);
            case 'strategist':
                return t('style.strategistVisitor', values);
            case 'theoretician':
                return t('style.theoreticianVisitor', values);
            case 'allRounder':
                return t('style.allRounderVisitor', values);
        }
    }
    switch (id) {
        case 'tactician':
            return t('style.tacticianLine', values);
        case 'endgame':
            return t('style.endgameLine', values);
        case 'analyst':
            return t('style.analystLine', values);
        case 'strategist':
            return t('style.strategistLine', values);
        case 'theoretician':
            return t('style.theoreticianLine', values);
        case 'allRounder':
            return t('style.allRounderLine', values);
    }
}

function slideLead(t: WrappedTranslator, id: DataSlideId, name: string, visitor: boolean): string {
    if (visitor) {
        switch (id) {
            case 'time':
                return t('lead.timeVisitor', { name });
            case 'biggestMonth':
                return t('lead.monthVisitor', { name });
            case 'focus':
                return t('lead.focusVisitor', { name });
            case 'topTasks':
                return t('lead.tasksVisitor', { name });
            case 'points':
                return t('lead.pointsVisitor', { name });
            case 'games':
                return t('lead.gamesVisitor', { name });
            case 'rating':
                return t('lead.ratingVisitor', { name });
            case 'graduations':
                return t('lead.graduationsVisitor', { name });
            case 'style':
                return t('lead.styleVisitor', { name });
            case 'clock':
                return t('lead.clockVisitor', { name });
            case 'run':
                return t('lead.runVisitor', { name });
        }
    }
    switch (id) {
        case 'time':
            return t('lead.timeOwner');
        case 'biggestMonth':
            return t('lead.monthOwner');
        case 'focus':
            return t('lead.focusOwner');
        case 'topTasks':
            return t('lead.tasksOwner');
        case 'points':
            return t('lead.pointsOwner');
        case 'games':
            return t('lead.gamesOwner');
        case 'rating':
            return t('lead.ratingOwner');
        case 'graduations':
            return t('lead.graduationsOwner');
        case 'style':
            return t('lead.styleOwner');
        case 'clock':
            return t('lead.clockOwner');
        case 'run':
            return t('lead.runOwner');
    }
}

export function WrappedStory({
    review,
    username,
    year,
    source,
    user = null,
}: {
    review: YearReviewCardSource;
    username: string;
    year: string;
    source: WrappedEntrySource;
    /** The member's public record. The clock slide and the clock pin come from it. */
    user?: MomentUserSource | null;
}) {
    const t = useTranslations('wrapped');
    const tShare = useTranslations('profile.yearReview.share');
    const tCategory = useTranslations('enums.requirementCategory');
    const tRating = useTranslations('enums.ratingSystem');
    const tCommon = useTranslations('common');
    const locale = useLocale();
    const router = useRouter();
    const auth = useAuth();
    const reduced = useReducedMotion();
    const stageRef = useRef<HTMLDivElement>(null);
    const opened = useRef(false);
    const completed = useRef(false);
    const heldAt = useRef(0);
    const owner = auth.status === AuthStatus.Authenticated && auth.user?.username === username;

    const slides = useMemo(() => {
        const formatMinutes = (minutes: number) =>
            formatTime(minutes, (key, values) => {
                if (key === 'timeMinutes') {
                    return tCommon('timeMinutes', { minutes: Number(values?.minutes ?? 0) });
                }
                if (key === 'timeHours') {
                    return tCommon('timeHours', { hours: Number(values?.hours ?? 0) });
                }
                return tCommon('timeHoursMinutes', {
                    hours: Number(values?.hours ?? 0),
                    minutes: Number(values?.minutes ?? 0),
                });
            });
        const labels: StoryLabels = {
            audience: owner ? 'owner' : 'visitor',
            coverOwner: ({ name, year: period }) => t('coverOwner', { name, year: period }),
            coverVisitor: ({ name, year: period }) => t('coverVisitor', { name, year: period }),
            timePercentile: (percent) => t('timePercentile', { percent }),
            biggestMonth: ({ time }) => t('monthTime', { time }),
            focus: ({ category, percent }) => t('focus', { category, percent }),
            pointsPercentile: (percent) => t('pointsPercentile', { percent }),
            win: t('wins'),
            draw: t('draws'),
            loss: t('losses'),
            analysis: t('analyses'),
            ratingLine: (values) => t('ratingLine', values),
            graduations: (count) => t('graduations', { count }),
            styleTitle: (id) => styleTitle(t, id),
            styleLine: ({ id, percent, name }) => styleLine(t, id, percent, name, !owner),
            formatMinutes,
            formatCategory: (category) => categoryLabel(tCategory, category),
            formatSystem: (system) => formatRatingSystem(system, tRating),
            clockHeadline: (pace) => {
                const name = review.displayName ?? '';
                if (pace === 'fast') {
                    return owner ? t('clock.fastOwner') : t('clock.fastVisitor', { name });
                }
                return owner ? t('clock.slowOwner') : t('clock.slowVisitor', { name });
            },
            clockBody: (pace) => (pace === 'fast' ? t('clock.fastBody') : t('clock.slowBody')),
            clockRating: t('clock.rating'),
            clockGames: (count) => t('clock.games', { count }),
            runLabel: (count) => t('run.label', { count }),
            runSentence: (values) => t('run.sentence', values),
        };
        return buildStory(review, labels, locale, { user });
    }, [review, user, locale, owner, t, tCategory, tCommon, tRating]);

    // `from` is the slide the story came from, so the new one knows what it replaces.
    const [place, setPlace] = useState({ index: 0, from: 0 });
    const [paused, setPaused] = useState(false);
    const [holding, setHolding] = useState(false);
    // The slide the viewer is reading by hand. It waits for them.
    const [engaged, setEngaged] = useState<number | null>(null);
    const index = place.index;
    const slide = slides[Math.min(index, Math.max(0, slides.length - 1))];

    useEffect(() => {
        stageRef.current?.focus();
    }, []);

    useEffect(() => {
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = previous;
        };
    }, []);

    useEffect(() => {
        if (opened.current) {
            return;
        }
        opened.current = true;
        trackEvent(EventType.WrappedOpen, { year, source });
        trackEvent(EventType.WrappedEntryClick, { year, source });
    }, [year, source]);

    useEffect(() => {
        if (slide?.id === 'summary' && !completed.current) {
            completed.current = true;
            trackEvent(EventType.WrappedComplete, { year });
        }
    }, [slide, year]);

    if (!slide) {
        return null;
    }

    const formatMinutes = (minutes: number) =>
        formatTime(minutes, (key, values) => {
            if (key === 'timeMinutes') {
                return tCommon('timeMinutes', { minutes: Number(values?.minutes ?? 0) });
            }
            if (key === 'timeHours') {
                return tCommon('timeHours', { hours: Number(values?.hours ?? 0) });
            }
            return tCommon('timeHoursMinutes', {
                hours: Number(values?.hours ?? 0),
                minutes: Number(values?.minutes ?? 0),
            });
        });
    // A profile needs a sign-in. The postmortem is public.
    const close = () => {
        const profile = `/profile/${encodeURIComponent(username)}`;
        router.push(
            auth.status === AuthStatus.Authenticated ? profile : `${profile}/postmortem/${year}`,
        );
    };
    const step = (direction: 'next' | 'back') =>
        setPlace((current) => {
            const to = stepStory(current.index, slides.length, direction);
            return to === current.index ? current : { index: to, from: current.index };
        });
    const next = () => step('next');
    const actions: SlideActions = {
        engage: () => setEngaged(index),
        hold: setHolding,
        step,
        formatMinutes,
        monthLine: (time) => t('monthTime', { time }),
    };
    const interactive = slide.id === 'biggestMonth' || slide.id === 'focus';
    const cover = slides[0];
    const name = cover?.id === 'cover' ? cover.name : '';
    const brand = t('name');
    const slideLabels: SlideLabels = {
        points: tShare('card.heroPoints'),
        rating: tShare('card.heroRating'),
        again: t('clock.again'),
        coverLine: owner ? t('coverLineOwner', { year }) : t('coverLineVisitor', { year }),
        hours: tShare('card.heroHours'),
        timeSay: (time) =>
            owner ? t('timeSayOwner', { time }) : t('timeSayVisitor', { name, time }),
        monthBest: (time) =>
            owner ? t('monthBestOwner', { time }) : t('monthBestVisitor', { name, time }),
    };
    const lead =
        slide.id === 'summary'
            ? ''
            : slide.id === 'cover'
              ? brand
              : slideLead(t, slide.id, name, !owner);
    const last = index >= slides.length - 1;
    const onBlue = slide.id === 'time';
    const progressColor = onBlue ? DOJO.white : DOJO.orange;
    const running =
        shouldAutoAdvance(index, slides.length, paused, holding, reduced) && engaged !== index;
    // While a finger rests on the slide, everything that is not the slide steps back.
    const chrome = {
        opacity: holding ? 0 : 1,
        transition: reduced ? 'none' : holding ? 'opacity 200ms ease 240ms' : 'opacity 140ms ease',
    } as const;
    const mask = segmentMask(slides.length);
    const progressBar = {
        position: 'absolute',
        inset: 0,
        maskImage: mask,
        WebkitMaskImage: mask,
    } as const;

    return (
        <Box
            sx={{
                position: 'fixed',
                inset: 0,
                zIndex: 1400,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                bgcolor: DOJO.ink,
            }}
        >
            <Box
                ref={stageRef}
                tabIndex={0}
                role='region'
                aria-label={t('progress', { current: index + 1, total: slides.length })}
                data-testid='wrapped-stage'
                data-slide={slide.id}
                onKeyDown={(event) => onKeyDown(event, step, setPaused, close)}
                sx={{
                    position: 'relative',
                    width: '100%',
                    height: '100%',
                    overflow: 'hidden',
                    containerType: 'size',
                    bgcolor: DOJO.ink,
                    color: DOJO.white,
                    fontFamily: BODY_FAMILY,
                    outline: 'none',
                    '&:focus-visible': {
                        outline: `2px solid ${onBlue ? DOJO.white : DOJO.orange}`,
                        outlineOffset: -2,
                    },
                    '& ::selection': { bgcolor: DOJO.orange, color: DOJO.onOrange },
                    '@media (min-width: 600px)': {
                        boxSizing: 'content-box',
                        border: `1px solid ${DOJO.hairline}`,
                        borderRadius: '12px',
                        height: 'min(calc(100dvh - 34px), calc(480px * 16 / 9))',
                        width: 'min(480px, calc((100dvh - 34px) * 9 / 16))',
                    },
                    ...storyKeyframesSx,
                }}
            >
                <Box
                    aria-hidden
                    sx={{
                        position: 'absolute',
                        top: 16,
                        left: 20,
                        right: 60,
                        height: 4,
                        zIndex: 4,
                        ...chrome,
                    }}
                >
                    <Box sx={{ ...progressBar, bgcolor: 'rgba(255, 255, 255, 0.35)' }} />
                    {last || reduced ? (
                        <Box
                            sx={{
                                ...progressBar,
                                bgcolor: progressColor,
                                clipPath: `inset(0 ${coveredAfter(index + 1, slides.length, false)} 0 0)`,
                            }}
                        />
                    ) : (
                        <Box
                            key={index}
                            data-testid='wrapped-progress'
                            onAnimationEnd={next}
                            style={
                                {
                                    '--wrapped-from': coveredAfter(index, slides.length, true),
                                    '--wrapped-to': coveredAfter(index + 1, slides.length, false),
                                } as CSSProperties
                            }
                            sx={{
                                ...progressBar,
                                bgcolor: progressColor,
                                animation: `wrapped-progress ${SLIDE_MS}ms linear both`,
                                animationPlayState: running ? 'running' : 'paused',
                            }}
                        />
                    )}
                </Box>
                <Button
                    aria-label={t('close')}
                    onClick={close}
                    sx={{
                        position: 'absolute',
                        top: 0,
                        right: 6,
                        zIndex: 4,
                        minWidth: 44,
                        minHeight: 44,
                        borderRadius: '4px',
                        color: DOJO.white,
                        ...chrome,
                        '&:hover': { bgcolor: 'rgba(255, 255, 255, 0.06)' },
                        '&:focus-visible': {
                            outline: `2px solid ${progressColor}`,
                            outlineOffset: -4,
                        },
                    }}
                >
                    <Close sx={{ fontSize: '1.35rem' }} />
                </Button>
                <Box sx={srOnly} aria-live='polite'>
                    {slide.id === 'summary'
                        ? t('summaryReady')
                        : [slide.id === 'cover' ? '' : lead, slideAnnouncement(slide)]
                              .filter(Boolean)
                              .join('. ')}
                </Box>
                <Box
                    key={`${slide.id}-${index}`}
                    sx={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        px: 3,
                        pt: slide.id === 'summary' ? 6 : 0,
                        pb: slide.id === 'summary' ? 2 : 0,
                        overflow: 'hidden',
                        // Over the tap zones, and clear to them. Only a chart takes the pointer.
                        zIndex: 3,
                        pointerEvents: slide.id === 'summary' ? 'auto' : 'none',
                    }}
                >
                    {slide.id === 'summary' ? (
                        <SummarySlide
                            review={review}
                            username={username}
                            year={year}
                            user={user}
                            onReplay={() => setPlace({ index: 0, from: index })}
                        />
                    ) : (
                        <StorySlideView
                            slide={slide}
                            lead={lead}
                            hint={t('tapToStart')}
                            reduced={reduced}
                            actions={actions}
                            labels={slideLabels}
                        />
                    )}
                </Box>
                {FOOTLESS.has(slide.id) ? null : (
                    <Stack
                        direction='row'
                        aria-hidden
                        sx={{
                            ...bodySx,
                            position: 'absolute',
                            left: 24,
                            right: 24,
                            bottom: 20,
                            zIndex: 3,
                            justifyContent: 'space-between',
                            gap: 2,
                            fontSize: '0.9375rem',
                            lineHeight: 1.3,
                            color: slide.id === 'style' ? DOJO.white : DOJO.muted,
                            pointerEvents: 'none',
                            ...chrome,
                        }}
                    >
                        <span>{POSTMORTEM_CARD_FOOTER}</span>
                        {interactive && engaged !== index ? <span>{t('scrubHint')}</span> : null}
                    </Stack>
                )}
                {slide.id === 'summary' ? null : (
                    <TapZones
                        ring={progressColor}
                        previousLabel={t('previous')}
                        nextLabel={t('next')}
                        onHoldStart={() => {
                            heldAt.current = Date.now();
                            setHolding(true);
                        }}
                        onHoldEnd={() => setHolding(false)}
                        onPrevious={() => {
                            if (Date.now() - heldAt.current < 280) {
                                step('back');
                            }
                        }}
                        onNext={() => {
                            if (Date.now() - heldAt.current < 280) {
                                step('next');
                            }
                        }}
                    />
                )}
            </Box>
        </Box>
    );
}

function categoryLabel(
    tCategory: ReturnType<typeof useTranslations<'enums.requirementCategory'>>,
    category: string,
): string {
    switch (category) {
        case 'Welcome to the Dojo':
            return tCategory('Welcome to the Dojo');
        case 'Games + Analysis':
            return tCategory('Games + Analysis');
        case 'Tactics':
            return tCategory('Tactics');
        case 'Middlegames + Strategy':
            return tCategory('Middlegames + Strategy');
        case 'Endgame':
            return tCategory('Endgame');
        case 'Opening':
            return tCategory('Opening');
        case 'Graduation':
            return tCategory('Graduation');
        case 'Non-Dojo':
            return tCategory('Non-Dojo');
        case 'Suggested Tasks':
            return tCategory('Suggested Tasks');
        case 'Pinned Tasks':
            return tCategory('Pinned Tasks');
        default:
            return category;
    }
}

function onKeyDown(
    event: KeyboardEvent<HTMLDivElement>,
    step: (direction: 'next' | 'back') => void,
    setPaused: (update: (current: boolean) => boolean) => void,
    close: () => void,
) {
    if (event.key === 'ArrowRight') {
        event.preventDefault();
        step('next');
    } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        step('back');
    } else if (event.key === ' ' && event.target === event.currentTarget) {
        event.preventDefault();
        setPaused((current) => !current);
    } else if (event.key === 'Escape') {
        event.preventDefault();
        close();
    } else if (event.key === 'Tab') {
        const root = event.currentTarget;
        const items = [...root.querySelectorAll<HTMLElement>('button, a[href]')].filter(
            (item) => !item.hasAttribute('disabled'),
        );
        const first = items[0];
        const last = items[items.length - 1];
        if (!first || !last) {
            return;
        }
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    }
}

function TapZones({
    ring,
    previousLabel,
    nextLabel,
    onHoldStart,
    onHoldEnd,
    onPrevious,
    onNext,
}: {
    ring: string;
    previousLabel: string;
    nextLabel: string;
    onHoldStart: () => void;
    onHoldEnd: () => void;
    onPrevious: () => void;
    onNext: () => void;
}) {
    const zone = {
        position: 'absolute',
        top: 56,
        bottom: 0,
        border: 0,
        p: 0,
        bgcolor: 'transparent',
        cursor: 'pointer',
        color: 'transparent',
        zIndex: 2,
        '&:focus-visible': { outline: `2px solid ${ring}`, outlineOffset: -8 },
    } as const;
    return (
        <>
            <Box
                component='button'
                type='button'
                aria-label={previousLabel}
                data-testid='wrapped-previous'
                onPointerDown={onHoldStart}
                onPointerUp={onHoldEnd}
                onPointerCancel={onHoldEnd}
                onClick={onPrevious}
                sx={{ ...zone, left: 0, width: '30%' }}
            />
            <Box
                component='button'
                type='button'
                aria-label={nextLabel}
                data-testid='wrapped-next'
                onPointerDown={onHoldStart}
                onPointerUp={onHoldEnd}
                onPointerCancel={onHoldEnd}
                onClick={onNext}
                sx={{ ...zone, left: '30%', width: '70%' }}
            />
        </>
    );
}

const srOnly = {
    position: 'absolute',
    width: 1,
    height: 1,
    padding: 0,
    margin: -1,
    overflow: 'hidden',
    clip: 'rect(0 0 0 0)',
    whiteSpace: 'nowrap',
    border: 0,
} as const;
