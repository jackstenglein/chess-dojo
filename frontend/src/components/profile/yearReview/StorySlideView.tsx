'use client';

import kostyaImage from '@/components/landing/kostya.webp';
import boardsImage from '@/components/landing/pricing-background.webp';
import CohortIcon from '@/scoreboard/CohortIcon';
import { ChessDojoIcon } from '@/style/ChessDojoIcon';
import { Box, Stack } from '@mui/material';
import { useLocale } from 'next-intl';
import Image from 'next/image';
import { ReactNode, useState } from 'react';
import { areaColor } from './share/areaColor';
import {
    FocusBar,
    GameStat,
    MonthBar,
    monthName,
    StorySlide,
    TaskRow,
    TrendPoint,
} from './share/buildStory';
import { Runner, runnerKeyframes } from './wrapped/Runner';
import { scrubSurface, SlideActions, useScrub } from './wrapped/scrub';
import { BLUE_BAND, DOJO, PHOTO_INK } from './wrapped/tokens';
import { bodySx, condensedSx, displaySx, fitDisplay } from './wrapped/type';

export type { SlideActions } from './wrapped/scrub';

/** A name on a picture is not translated. */
const COVER_SENSEI = 'IM Kostya Kavutskiy';

export function slideAnnouncement(slide: StorySlide): string {
    switch (slide.id) {
        case 'cover':
            return slide.title;
        case 'time':
            return [slide.value, slide.sentence].filter(Boolean).join('. ');
        case 'biggestMonth':
            return `${slide.month}. ${slide.time}`;
        case 'run':
            return `${slide.value} ${slide.label}. ${slide.sentence}`;
        case 'focus':
            return [
                slide.sentence,
                ...shownAreas(slide.all)
                    .slice(1)
                    .map((area) => `${area.label} ${area.percent}%`),
            ].join('. ');
        case 'topTasks':
            return slide.tasks.map((task) => `${task.name}, ${task.time}`).join('. ');
        case 'points':
            return [slide.value, slide.sentence].filter(Boolean).join('. ');
        case 'games':
            return [slide.total, ...slide.stats.map((stat) => `${stat.label} ${stat.value}`)].join(
                '. ',
            );
        case 'clock':
            return `${slide.headline} ${slide.body} ${slide.rating} ${slide.ratingLabel}. ${slide.games} ${slide.gamesLabel}`;
        case 'rating':
            return `${slide.change}. ${slide.line}`;
        case 'graduations':
            return `${slide.sentence}. ${slide.cohorts.join(', ')}`;
        case 'style':
            return `${slide.title}. ${slide.line}`;
        case 'summary':
            return '';
    }
}

export interface SlideLabels {
    points: string;
    rating: string;
    /** The accessible name of the press that plays the clock slide again. */
    again: string;
    /** Under the name on the cover. */
    coverLine: string;
    hours: string;
    /** The time slide's statement, for the year's time. */
    timeSay: (time: string) => string;
    /** The month slide's line for the biggest month. */
    monthBest: (time: string) => string;
}

/** An area under one percent would read "0%". */
function shownAreas(areas: FocusBar[]): FocusBar[] {
    return areas.filter((area, order) => order === 0 || area.percent >= 1);
}

/** The words of a slide start here, under the progress bar and the close button. */
const TOP = 'max(68px, 9.5cqh)';
/** The foot of a slide belongs to the web address. */
const FOOT = 60;
const TITLE_SIZE = 'clamp(1.25rem, 5.6cqw, 1.75rem)';
const BODY_SIZE = 'clamp(1rem, 4.3cqw, 1.25rem)';
const SMALL_SIZE = 'clamp(0.9375rem, 3.9cqw, 1.0625rem)';

function Slide({ children, foot = FOOT }: { children: ReactNode; foot?: number }) {
    return (
        <Stack sx={{ position: 'relative', flex: 1, minHeight: 0, pt: TOP, pb: `${foot}px` }}>
            {children}
        </Stack>
    );
}

/** The one big number of a slide. */
function Figure({ children, color = DOJO.orange }: { children: string; color?: string }) {
    return (
        <Box
            component='p'
            sx={{
                ...displaySx,
                color,
                fontSize: `min(${fitDisplay(children, 37)}, 24cqh)`,
                lineHeight: 0.98,
                // A comma hangs under the line, over the capitals that follow.
                pb: children.includes(',') ? '0.12em' : 0,
                whiteSpace: 'nowrap',
                fontVariantNumeric: 'tabular-nums',
            }}
        >
            {children}
        </Box>
    );
}

function Headline({ children, most = 13.7 }: { children: string; most?: number }) {
    return (
        <Box
            component='h2'
            sx={{
                ...displaySx,
                color: DOJO.white,
                fontSize: `min(${fitDisplay(children, most, 87, true)}, 9cqh)`,
                // Room for the dots of a capital Ü.
                lineHeight: 1.14,
                textTransform: 'uppercase',
            }}
        >
            {children}
        </Box>
    );
}

function Sentence({ children, lines }: { children: ReactNode; lines?: number }) {
    return (
        <Box
            component='p'
            sx={{
                ...bodySx,
                mt: 1.25,
                fontSize: BODY_SIZE,
                minHeight: lines ? `${(lines * 1.45).toFixed(2)}em` : undefined,
                fontVariantNumeric: 'tabular-nums',
            }}
        >
            {children}
        </Box>
    );
}

function monthLetters(key: string, locale: string): string {
    return new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(
        new Date(Date.UTC(2020, Number(key) - 1, 1)),
    );
}

/** One bar a month, the picked one in orange. */
function MonthBars({ bars, picked, locale }: { bars: MonthBar[]; picked: number; locale: string }) {
    const most = Math.max(1, ...bars.map((bar) => bar.minutes));
    return (
        <Box sx={{ display: 'flex', alignItems: 'stretch', height: '100%', gap: '1.4cqw' }}>
            {bars.map((bar, index) => {
                const chosen = picked === index;
                return (
                    <Stack
                        key={bar.key}
                        data-scrub
                        sx={{ flex: 1, minWidth: 0, justifyContent: 'flex-end' }}
                    >
                        <Box
                            sx={{
                                height: `${((bar.minutes / most) * 100).toFixed(1)}%`,
                                flexShrink: 1,
                                minHeight: bar.minutes > 0 ? '4px' : 0,
                                bgcolor: chosen ? DOJO.orange : DOJO.outline,
                            }}
                        />
                        <Box
                            component='span'
                            sx={{
                                ...condensedSx,
                                flexShrink: 0,
                                pt: 1,
                                borderTop: `1px solid ${DOJO.hairline}`,
                                fontSize: SMALL_SIZE,
                                textAlign: 'center',
                                color: chosen ? DOJO.white : DOJO.muted,
                            }}
                        >
                            {monthLetters(bar.key, locale).slice(0, 1).toUpperCase()}
                        </Box>
                    </Stack>
                );
            })}
        </Box>
    );
}

/** The year as twelve squares, with the unbroken run filled in. */
function RunCalendar({
    bars,
    from,
    to,
    locale,
}: {
    bars: MonthBar[];
    from: string;
    to: string;
    locale: string;
}) {
    return (
        <Box
            sx={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gridTemplateRows: 'repeat(3, 1fr)',
                gap: '1.6cqw',
                height: '100%',
            }}
        >
            {bars.map((bar) => {
                const inRun = bar.key >= from && bar.key <= to;
                return (
                    <Box
                        key={bar.key}
                        sx={{
                            ...condensedSx,
                            display: 'flex',
                            alignItems: 'flex-end',
                            p: '2.4cqw',
                            fontSize: TITLE_SIZE,
                            lineHeight: 1,
                            bgcolor: inRun ? DOJO.orange : 'transparent',
                            color: inRun ? DOJO.onOrange : DOJO.muted,
                            boxShadow: inRun ? 'none' : `inset 0 0 0 1px ${DOJO.hairline}`,
                        }}
                    >
                        {monthLetters(bar.key, locale)}
                    </Box>
                );
            })}
        </Box>
    );
}

/** The year as one bar, cut by the site's own area colors. */
function AreaBar({ areas, picked }: { areas: FocusBar[]; picked: number | null }) {
    return (
        <Box
            aria-hidden
            sx={{ display: 'flex', gap: '3px', flex: 1, minHeight: 0, maxHeight: '26cqh' }}
        >
            {areas.map((area, index) => (
                <Box
                    key={area.key}
                    sx={{
                        flex: `${Math.max(area.minutes, 1)} 1 0`,
                        minWidth: '6px',
                        bgcolor: areaColor(area.key),
                        opacity: picked === null || picked === index ? 1 : 0.35,
                    }}
                />
            ))}
        </Box>
    );
}

function AreaRows({ areas, picked }: { areas: FocusBar[]; picked: number }) {
    return (
        <Stack component='ul' sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {areas.map((area, index) => (
                <Box
                    key={area.key}
                    component='li'
                    data-scrub
                    sx={{
                        ...condensedSx,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.5,
                        minHeight: 'clamp(36px, 6cqh, 54px)',
                        borderTop: `1px solid ${DOJO.hairline}`,
                        fontSize: TITLE_SIZE,
                        color: picked === index ? DOJO.white : DOJO.muted,
                    }}
                >
                    <Box
                        sx={{ flex: 'none', width: 14, height: 14, bgcolor: areaColor(area.key) }}
                    />
                    <Box
                        component='span'
                        sx={{
                            flex: 1,
                            minWidth: 0,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                        }}
                    >
                        {area.label}
                    </Box>
                    <span>{area.percent}%</span>
                </Box>
            ))}
        </Stack>
    );
}

function TaskRows({ tasks }: { tasks: TaskRow[] }) {
    return (
        <Stack component='ol' sx={{ listStyle: 'none', m: 0, p: 0, flex: 1, minHeight: 0 }}>
            {tasks.map((task, index) => (
                <Box
                    key={`${task.name}-${index}`}
                    component='li'
                    sx={{
                        flex: 1,
                        display: 'grid',
                        gridTemplateColumns: '17cqw 1fr',
                        alignItems: 'center',
                        borderTop: `1px solid ${DOJO.hairline}`,
                    }}
                >
                    <Box
                        component='span'
                        aria-hidden
                        sx={{ ...displaySx, fontSize: '17cqw', lineHeight: 1, color: DOJO.orange }}
                    >
                        {index + 1}
                    </Box>
                    <Box sx={{ minWidth: 0 }}>
                        <Box
                            component='h3'
                            sx={{
                                ...condensedSx,
                                fontSize: 'clamp(1.5rem, 7cqw, 2.125rem)',
                                color: DOJO.white,
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                                overflowWrap: 'anywhere',
                            }}
                        >
                            {task.name}
                        </Box>
                        <Box
                            component='p'
                            sx={{
                                ...bodySx,
                                mt: 0.5,
                                fontSize: BODY_SIZE,
                                fontVariantNumeric: 'tabular-nums',
                            }}
                        >
                            {task.time}
                        </Box>
                    </Box>
                </Box>
            ))}
        </Stack>
    );
}

/** A hundred active members, the ones with fewer points filled, then the member in orange. */
function HundredMembers({ percent }: { percent: number }) {
    return (
        <Box
            aria-hidden
            sx={{
                display: 'grid',
                gridTemplateColumns: 'repeat(10, 1fr)',
                gap: '1cqw',
                // The largest square that fits the room the words leave.
                width: 'min(100cqw, 100cqh)',
            }}
        >
            {Array.from({ length: 100 }, (_, index) => (
                <Box
                    key={index}
                    sx={{
                        aspectRatio: '1',
                        bgcolor:
                            index === percent
                                ? DOJO.orange
                                : index < percent
                                  ? DOJO.outline
                                  : DOJO.hairline,
                    }}
                />
            ))}
        </Box>
    );
}

/** Wins in white, draws in gray, losses open: the way a crosstable marks them. */
const RESULT_FILL: Record<GameStat['id'], string> = {
    win: DOJO.white,
    draw: DOJO.outline,
    loss: 'transparent',
    analysis: DOJO.hairline,
};

function Results({ stats }: { stats: GameStat[] }) {
    return (
        <Stack component='dl' sx={{ m: 0, flex: 1, minHeight: 0, gap: '3px' }}>
            {stats.map((stat) => {
                const dark = stat.id === 'win' || stat.id === 'draw';
                return (
                    <Box
                        key={stat.id}
                        sx={{
                            flex: `${stat.count} 1 0`,
                            minHeight: 'min(17cqw, 9cqh)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 2,
                            px: '4.5cqw',
                            bgcolor: RESULT_FILL[stat.id],
                            boxShadow:
                                stat.id === 'loss' ? `inset 0 0 0 1px ${DOJO.outline}` : 'none',
                            color: dark ? DOJO.ink : DOJO.white,
                        }}
                    >
                        <Box component='dt' sx={{ ...condensedSx, fontSize: TITLE_SIZE }}>
                            {stat.label}
                        </Box>
                        <Box
                            component='dd'
                            sx={{
                                ...displaySx,
                                fontSize: 'min(11cqw, 6cqh)',
                                lineHeight: 1,
                                fontVariantNumeric: 'tabular-nums',
                            }}
                        >
                            {stat.value}
                        </Box>
                    </Box>
                );
            })}
        </Stack>
    );
}

/** The year's rating as one line, from edge to edge. */
function TrendLine({ trend }: { trend: TrendPoint[] }) {
    if (trend.length < 3) {
        return null;
    }
    const ratings = trend.map((point) => point.rating);
    const low = Math.min(...ratings);
    const span = Math.max(1, Math.max(...ratings) - low);
    const x = (point: TrendPoint) => point.at * 100;
    const y = (point: TrendPoint) => 94 - ((point.rating - low) / span) * 86;
    const last = trend[trend.length - 1];
    return (
        <Box aria-hidden sx={{ position: 'relative', height: '100%', ml: -3, mr: 1.5 }}>
            <Box
                component='svg'
                viewBox='0 0 100 100'
                preserveAspectRatio='none'
                sx={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}
            >
                <polyline
                    points={trend
                        .map((point) => `${x(point).toFixed(2)},${y(point).toFixed(2)}`)
                        .join(' ')}
                    fill='none'
                    stroke={DOJO.white}
                    strokeWidth='4'
                    strokeLinejoin='round'
                    vectorEffect='non-scaling-stroke'
                />
            </Box>
            <Box
                sx={{
                    position: 'absolute',
                    left: `${x(last)}%`,
                    top: `${y(last)}%`,
                    width: 20,
                    height: 20,
                    m: '-10px 0 0 -10px',
                    borderRadius: '50%',
                    bgcolor: DOJO.orange,
                }}
            />
        </Box>
    );
}

function Fact({ value, label }: { value: string; label: string }) {
    return (
        <Box sx={{ minWidth: 0 }}>
            <Box
                component='p'
                sx={{
                    ...displaySx,
                    color: DOJO.white,
                    fontSize: 'max(1.5rem, 9cqw)',
                    lineHeight: 1.1,
                    fontVariantNumeric: 'tabular-nums',
                }}
            >
                {value}
            </Box>
            <Box component='p' sx={{ ...bodySx, fontSize: SMALL_SIZE, lineHeight: 1.3 }}>
                {label}
            </Box>
        </Box>
    );
}

/** The mark and the name, for the first and the last slide. */
function Logo() {
    return (
        <Stack direction='row' sx={{ alignItems: 'center', gap: 1.25, color: DOJO.white }}>
            <ChessDojoIcon sx={{ fontSize: 'clamp(2rem, 9cqw, 2.6rem)' }} />
            <Box component='span' sx={{ ...condensedSx, fontSize: TITLE_SIZE, lineHeight: 1 }}>
                ChessDojo
            </Box>
        </Stack>
    );
}

export function StorySlideView({
    slide,
    lead,
    hint,
    reduced,
    actions,
    labels,
}: {
    slide: Exclude<StorySlide, { id: 'summary' }>;
    /** One line that says what the slide's answer is. */
    lead: string;
    /** Under the cover title: how to move on. */
    hint: string;
    reduced: boolean;
    actions: SlideActions;
    labels: SlideLabels;
}) {
    const locale = useLocale();
    // The part of a chart the viewer is reading. Null is the slide's own answer.
    const [picked, setPicked] = useState<number | null>(null);
    const monthScrub = useScrub('x', actions, setPicked, () => undefined);
    const areaScrub = useScrub('y', actions, setPicked, () => undefined);

    switch (slide.id) {
        case 'cover':
            return (
                <Slide foot={24}>
                    <Box
                        sx={{
                            position: 'absolute',
                            right: '-13cqw',
                            bottom: '-3cqh',
                            width: 'min(86cqw, 50cqh)',
                        }}
                    >
                        <Image
                            src={kostyaImage}
                            alt=''
                            priority
                            sizes='(min-width: 600px) 420px, 86vw'
                            style={{ display: 'block', width: '100%', height: 'auto' }}
                        />
                    </Box>
                    <Logo />
                    <Box
                        component='h1'
                        sx={{
                            ...displaySx,
                            position: 'relative',
                            mt: 'min(6cqw, 3cqh)',
                            color: DOJO.white,
                            textTransform: 'uppercase',
                        }}
                    >
                        <Box
                            component='span'
                            sx={{
                                display: 'block',
                                fontSize: `min(${fitDisplay(slide.name, 20)}, 12cqh)`,
                            }}
                        >
                            {slide.name}
                        </Box>
                        <Box
                            component='span'
                            sx={{
                                display: 'block',
                                color: DOJO.orange,
                                fontSize: 'min(11cqw, 6.6cqh)',
                            }}
                        >
                            {labels.coverLine}
                        </Box>
                    </Box>
                    <Box
                        component='p'
                        sx={{
                            ...bodySx,
                            position: 'relative',
                            mt: 1.5,
                            fontSize: BODY_SIZE,
                            color: DOJO.white,
                        }}
                    >
                        {hint}
                    </Box>
                    <Box
                        component='p'
                        sx={{
                            ...condensedSx,
                            position: 'relative',
                            mt: 'auto',
                            width: '25cqw',
                            fontSize: BODY_SIZE,
                            color: DOJO.white,
                        }}
                    >
                        {COVER_SENSEI}
                    </Box>
                </Slide>
            );
        case 'time': {
            const hours = new Intl.NumberFormat(locale).format(Math.floor(slide.minutes / 60));
            const statement = {
                ...condensedSx,
                color: DOJO.white,
                // Text on the blue band is never smaller than 24px.
                fontSize: 'max(1.5rem, 6.4cqw)',
                textWrap: 'pretty',
            } as const;
            return (
                <>
                    <Box sx={{ position: 'absolute', inset: 0, background: BLUE_BAND }} />
                    <Slide>
                        <Box sx={{ my: 'auto' }}>
                            <Figure color={DOJO.white}>{hours}</Figure>
                            <Headline>{labels.hours}</Headline>
                            <Box component='p' sx={{ ...statement, mt: 2.5 }}>
                                {labels.timeSay(slide.value)}
                            </Box>
                            {slide.sentence ? (
                                <Box component='p' sx={{ ...statement, mt: 1.5 }}>
                                    {slide.sentence}
                                </Box>
                            ) : null}
                        </Box>
                    </Slide>
                </>
            );
        }
        case 'biggestMonth': {
            const own = slide.bars.findIndex((bar) => bar.key === slide.monthKey);
            const index = picked ?? own;
            const bar = slide.bars[index] ?? { key: slide.monthKey, minutes: slide.minutes };
            return (
                <Slide>
                    <Headline most={21}>
                        {index === own ? slide.month : monthName(bar.key, locale)}
                    </Headline>
                    <Sentence lines={2}>
                        {index === own
                            ? labels.monthBest(slide.time)
                            : actions.monthLine(actions.formatMinutes(Math.floor(bar.minutes)))}
                    </Sentence>
                    <Box {...monthScrub} sx={{ ...scrubSurface, flex: 1, minHeight: 0, mt: 2 }}>
                        <MonthBars bars={slide.bars} picked={index} locale={locale} />
                    </Box>
                </Slide>
            );
        }
        case 'run':
            return (
                <Slide>
                    <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: '4cqw' }}>
                        <Figure>{slide.value}</Figure>
                        <Box sx={{ flex: 1, minWidth: 0, pb: '2.4cqw' }}>
                            <Box
                                component='h2'
                                sx={{
                                    ...displaySx,
                                    color: DOJO.white,
                                    fontSize: 'min(12cqw, 7cqh)',
                                    textTransform: 'uppercase',
                                }}
                            >
                                {slide.label}
                            </Box>
                        </Box>
                    </Box>
                    <Sentence>{slide.sentence}</Sentence>
                    <Box sx={{ flex: 1, minHeight: 0, mt: 3 }}>
                        <RunCalendar
                            bars={slide.bars}
                            from={slide.from}
                            to={slide.to}
                            locale={locale}
                        />
                    </Box>
                </Slide>
            );
        case 'focus': {
            const areas = shownAreas(slide.all);
            const index = Math.min(picked ?? 0, areas.length - 1);
            const area = areas[index];
            return (
                <Slide>
                    <Figure>{`${area?.percent ?? slide.percent}%`}</Figure>
                    <Headline most={10.5}>{area?.label ?? slide.category}</Headline>
                    <Sentence>{lead}</Sentence>
                    <Stack
                        sx={{
                            flex: 1,
                            minHeight: 0,
                            justifyContent: 'flex-end',
                            pt: 'min(8cqw, 4cqh)',
                        }}
                    >
                        <AreaBar areas={areas} picked={picked === null ? null : index} />
                        <Box {...areaScrub} sx={{ ...scrubSurface, mt: 1.5 }}>
                            <AreaRows areas={areas} picked={index} />
                        </Box>
                    </Stack>
                </Slide>
            );
        }
        case 'topTasks':
            return (
                <Slide>
                    <Headline>{lead}</Headline>
                    <Box sx={{ flex: 1, minHeight: 0, display: 'flex', mt: 3 }}>
                        <TaskRows tasks={slide.tasks} />
                    </Box>
                </Slide>
            );
        case 'points':
            return (
                <Slide>
                    <Figure>{slide.value}</Figure>
                    <Headline>{labels.points}</Headline>
                    <Sentence>{slide.sentence ?? lead}</Sentence>
                    {slide.percent === null ? null : (
                        <Box
                            sx={{
                                containerType: 'size',
                                flex: 1,
                                minHeight: 0,
                                mt: 3,
                                display: 'flex',
                                alignItems: 'flex-end',
                            }}
                        >
                            <HundredMembers percent={slide.percent} />
                        </Box>
                    )}
                </Slide>
            );
        case 'games':
            return (
                <Slide>
                    <Figure>{slide.total}</Figure>
                    <Headline most={10.5}>{lead}</Headline>
                    <Box sx={{ flex: 1, minHeight: 0, display: 'flex', mt: 3 }}>
                        <Results stats={slide.stats} />
                    </Box>
                </Slide>
            );
        case 'clock':
            return (
                <Slide>
                    <Box
                        aria-hidden
                        sx={{
                            position: 'absolute',
                            right: '-30cqw',
                            bottom: '-13cqh',
                            width: 'min(104cqw, 58cqh)',
                            aspectRatio: '1',
                            borderRadius: '50%',
                            bgcolor: DOJO.orange,
                        }}
                    />
                    <Headline>{slide.headline}</Headline>
                    <Sentence>{slide.body}</Sentence>
                    <Stack
                        direction='row'
                        sx={{ gap: 4, mt: 2, pt: 2, borderTop: `1px solid ${DOJO.hairline}` }}
                    >
                        <Fact value={slide.rating} label={slide.ratingLabel} />
                        <Fact value={slide.games} label={slide.gamesLabel} />
                    </Stack>
                    <Box
                        sx={{
                            position: 'absolute',
                            right: '-1cqw',
                            bottom: '9cqh',
                            width: 'min(84cqw, 47cqh)',
                        }}
                    >
                        <Runner
                            pace={slide.pace}
                            reduced={reduced}
                            again={labels.again}
                            onPress={actions.engage}
                            onNext={() => actions.step('next')}
                        />
                    </Box>
                </Slide>
            );
        case 'rating':
            return (
                <Slide>
                    <Figure>{slide.change}</Figure>
                    <Headline most={10.5}>{labels.rating}</Headline>
                    <Sentence>{slide.line}</Sentence>
                    <Box sx={{ flex: 1, minHeight: 0, mt: 5, mb: 3 }}>
                        <TrendLine trend={slide.trend} />
                    </Box>
                </Slide>
            );
        case 'graduations': {
            const only = slide.cohorts.length === 1;
            const large = slide.cohorts.length <= 3;
            return (
                <Slide>
                    <Headline>{lead}</Headline>
                    <Stack
                        component='ul'
                        sx={{ listStyle: 'none', m: 0, mt: 'auto', p: 0, minHeight: 0 }}
                    >
                        {slide.cohorts.map((cohort) => (
                            <Stack
                                key={cohort}
                                component='li'
                                direction={only ? 'column' : 'row'}
                                sx={{
                                    alignItems: only ? 'flex-start' : 'center',
                                    gap: only ? 2 : '4cqw',
                                    py: only ? 0 : large ? 2 : 0.75,
                                    borderTop: only ? 0 : `1px solid ${DOJO.hairline}`,
                                }}
                            >
                                <CohortIcon
                                    cohort={cohort}
                                    size={only ? 200 : large ? 76 : 40}
                                    tooltip=''
                                />
                                <Box
                                    component='span'
                                    sx={{
                                        ...displaySx,
                                        color: DOJO.orange,
                                        fontSize: only ? '19cqw' : large ? '13cqw' : '7.5cqw',
                                        whiteSpace: 'nowrap',
                                        fontVariantNumeric: 'tabular-nums',
                                    }}
                                >
                                    {cohort}
                                </Box>
                            </Stack>
                        ))}
                    </Stack>
                </Slide>
            );
        }
        case 'style':
            return (
                <>
                    <Box sx={{ position: 'absolute', inset: 0 }}>
                        <Image
                            src={boardsImage}
                            alt=''
                            fill
                            sizes='(min-width: 600px) 860px, 200vw'
                            style={{ objectFit: 'cover' }}
                        />
                        <Box sx={{ position: 'absolute', inset: 0, background: PHOTO_INK }} />
                    </Box>
                    <Slide>
                        <Box sx={{ mt: 'auto' }}>
                            <Headline most={18}>{slide.title}</Headline>
                            <Box
                                component='p'
                                sx={{ ...bodySx, mt: 1.25, fontSize: BODY_SIZE, color: DOJO.white }}
                            >
                                {slide.line}
                            </Box>
                        </Box>
                    </Slide>
                </>
            );
    }
}

export const storyKeyframesSx = {
    '@keyframes wrapped-progress': {
        from: { clipPath: 'inset(0 var(--wrapped-from) 0 0)' },
        to: { clipPath: 'inset(0 var(--wrapped-to) 0 0)' },
    },
    ...runnerKeyframes,
} as const;
