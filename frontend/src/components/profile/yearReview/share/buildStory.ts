/**
 * The tap-through story for one year review.
 * A slide is included only when its rule passes. Nothing here is averaged or rounded up.
 */

import { compareCohorts } from '@/database/user';
import {
    eligiblePercentile,
    positive,
    PostmortemCardContent,
    PostmortemCardShare,
    YearReviewCardRating,
    YearReviewCardSource,
    YearReviewGameBreakdown,
} from './cardModel';
import { clockMoment, ClockPace, MomentUserSource, runMoment } from './moments';

export const STYLE_SLIDE_ENABLED = true;
export const MIN_WRAPPED_DATA_SLIDES = 3;

const STYLE_MIN_MINUTES = 10 * 60;
const STYLE_MIN_PERCENT = 35;
const MONTH_KEYS = [
    '01',
    '02',
    '03',
    '04',
    '05',
    '06',
    '07',
    '08',
    '09',
    '10',
    '11',
    '12',
] as const;

/** Left out of the focus slide and the style slide. */
const EXCLUDED_CATEGORIES = new Set(['Graduation', 'Non-Dojo', 'Suggested Tasks', 'Pinned Tasks']);

export type StyleId =
    'tactician' | 'endgame' | 'analyst' | 'strategist' | 'theoretician' | 'allRounder';

interface StyleCopy {
    title: string;
    line: string;
    visitorLine: string;
}

/**
 * Category, title, and the one line that explains it.
 * `STYLE_SLIDE_ENABLED` turns the whole slide off. Rename a title here, not in the matching code.
 * Welcome to the Dojo has no title: when it is the top area and at least 35%, the slide is skipped.
 */
export const STYLE_COPY: Record<StyleId, StyleCopy> = {
    tactician: {
        title: 'The Tactician',
        line: '{percent}% of your training was tactics',
        visitorLine: "{percent}% of {name}'s training was tactics",
    },
    endgame: {
        title: 'The Endgame Grinder',
        line: '{percent}% of your training was endgames',
        visitorLine: "{percent}% of {name}'s training was endgames",
    },
    analyst: {
        title: 'The Analyst',
        line: '{percent}% of your training was playing and analyzing your games',
        visitorLine: "{percent}% of {name}'s training was playing and analyzing {name}'s games",
    },
    strategist: {
        title: 'The Strategist',
        line: '{percent}% of your training was middlegames and strategy',
        visitorLine: "{percent}% of {name}'s training was middlegames and strategy",
    },
    theoretician: {
        title: 'The Theoretician',
        line: '{percent}% of your training was openings',
        visitorLine: "{percent}% of {name}'s training was openings",
    },
    allRounder: {
        title: 'The All-Rounder',
        line: 'No single area took more than {percent}% of your training',
        visitorLine: "No single area took more than {percent}% of {name}'s training",
    },
};

const STYLE_CATEGORY: Record<Exclude<StyleId, 'allRounder'>, string> = {
    tactician: 'Tactics',
    endgame: 'Endgame',
    analyst: 'Games + Analysis',
    strategist: 'Middlegames + Strategy',
    theoretician: 'Opening',
};

const WELCOME_CATEGORY = 'Welcome to the Dojo';

/** The most areas the focus slide and the share card list. */
const MAX_AREAS = 6;

export function styleCategory(id: StyleId): string | null {
    return id === 'allRounder' ? null : STYLE_CATEGORY[id];
}

export type StoryAudience = 'owner' | 'visitor';

export interface StoryLabels {
    audience: StoryAudience;
    coverOwner: (values: { name: string; year: string }) => string;
    coverVisitor: (values: { name: string; year: string }) => string;
    timePercentile: (percent: number) => string;
    biggestMonth: (values: { month: string; time: string }) => string;
    focus: (values: { category: string; percent: number }) => string;
    pointsPercentile: (percent: number) => string;
    win: string;
    draw: string;
    loss: string;
    analysis: string;
    ratingLine: (values: { system: string; start: string; current: string }) => string;
    graduations: (count: number) => string;
    styleTitle: (id: StyleId) => string;
    styleLine: (values: { id: StyleId; percent: number; name: string }) => string;
    formatMinutes: (minutes: number) => string;
    formatCategory: (category: string) => string;
    formatSystem: (system: string) => string;
    /** The clock slide's headline, for a fast or a slow player. */
    clockHeadline: (pace: ClockPace) => string;
    clockBody: (pace: ClockPace) => string;
    clockRating: string;
    clockGames: (count: number) => string;
    /** Under the count of months in a row. */
    runLabel: (months: number) => string;
    runSentence: (values: { from: string; to: string }) => string;
}

/** What the story reads besides the year review. */
export interface StoryExtras {
    /** The member's public record, for the clock slide. */
    user?: MomentUserSource | null;
}

export interface MonthBar {
    key: string;
    minutes: number;
}

/** One rating on the year's line. `at` runs from 0, the first rating, to 1, the last. */
export interface TrendPoint {
    at: number;
    rating: number;
}

export interface FocusBar {
    key: string;
    label: string;
    minutes: number;
    percent: number;
}

export interface TaskRow {
    name: string;
    minutes: number;
    time: string;
}

export interface GameStat {
    id: 'win' | 'draw' | 'loss' | 'analysis';
    label: string;
    count: number;
    value: string;
}

export type StorySlide =
    | { id: 'cover'; title: string; name: string; year: string }
    | { id: 'time'; value: string; minutes: number; sentence: string | null }
    | {
          id: 'biggestMonth';
          monthKey: string;
          month: string;
          minutes: number;
          time: string;
          sentence: string;
          bars: MonthBar[];
      }
    | {
          id: 'focus';
          categoryKey: string;
          category: string;
          percent: number;
          sentence: string;
          bars: FocusBar[];
          /** Every counted area, largest first. `bars` is its first three. */
          all: FocusBar[];
      }
    | { id: 'topTasks'; tasks: TaskRow[] }
    | {
          id: 'points';
          value: string;
          points: number;
          /** How many of a hundred active members earned fewer points. */
          percent: number | null;
          sentence: string | null;
      }
    | { id: 'games'; total: string; count: number; stats: GameStat[] }
    | {
          id: 'clock';
          pace: ClockPace;
          headline: string;
          body: string;
          rating: string;
          ratingLabel: string;
          games: string;
          gamesLabel: string;
      }
    | {
          id: 'run';
          months: number;
          value: string;
          label: string;
          sentence: string;
          /** Month keys, 01 to 12. */
          from: string;
          to: string;
          bars: MonthBar[];
      }
    | {
          id: 'rating';
          change: string;
          amount: number;
          line: string;
          system: string;
          /** The rating across the year. Empty when the history is too short to draw. */
          trend: TrendPoint[];
      }
    | { id: 'graduations'; count: number; sentence: string; cohorts: string[] }
    | {
          id: 'style';
          styleId: StyleId;
          /** The area the title comes from. The All-Rounder has none. */
          categoryKey: string | null;
          title: string;
          line: string;
          percent: number;
      }
    | { id: 'summary' };

export type DataSlideId = Exclude<StorySlide['id'], 'cover' | 'summary'>;

interface CountedCategory {
    key: string;
    minutes: number;
}

interface StyleFact {
    id: StyleId;
    percent: number;
}

function text(value: string | null | undefined): string {
    if (typeof value !== 'string') {
        return '';
    }
    return value.trim();
}

function floorTo(value: number, digits: number): number {
    const scale = 10 ** digits;
    return Math.floor(value * scale + 1e-9) / scale;
}

function formatFloored(locale: string, value: number, digits: number): string {
    return new Intl.NumberFormat(locale, {
        maximumFractionDigits: digits,
        minimumFractionDigits: 0,
    }).format(floorTo(value, digits));
}

function wholePercent(part: number, whole: number): number {
    if (!(whole > 0)) {
        return 0;
    }
    return Math.floor((part / whole) * 100);
}

function totalMinutes(review: YearReviewCardSource): number | null {
    return positive(review.total?.minutesSpent?.total?.value);
}

function countedCategories(review: YearReviewCardSource): CountedCategory[] {
    const raw = review.total?.minutesSpent?.byCategory;
    if (!raw || typeof raw !== 'object') {
        return [];
    }
    const rows: CountedCategory[] = [];
    for (const [key, value] of Object.entries(raw)) {
        if (EXCLUDED_CATEGORIES.has(key)) {
            continue;
        }
        const minutes = positive(value);
        if (minutes === null) {
            continue;
        }
        rows.push({ key, minutes });
    }
    rows.sort((a, b) => b.minutes - a.minutes || a.key.localeCompare(b.key));
    return rows;
}

/** The year's minutes. A missing or empty total is not replaced with a sum of categories. */
function shareBase(review: YearReviewCardSource): number | null {
    return totalMinutes(review);
}

function monthBars(review: YearReviewCardSource): { winner: MonthBar; bars: MonthBar[] } | null {
    const raw = review.total?.minutesSpent?.byPeriod;
    if (!raw || typeof raw !== 'object') {
        return null;
    }
    const bars = MONTH_KEYS.map((key) => ({ key, minutes: positive(raw[key]) ?? 0 }));
    const active = bars.filter((bar) => bar.minutes > 0);
    if (active.length < 2) {
        return null;
    }
    const winner = active.reduce((best, bar) => (bar.minutes > best.minutes ? bar : best));
    return { winner, bars };
}

function taskRows(review: YearReviewCardSource): { name: string; minutes: number }[] | null {
    const raw = review.total?.minutesSpent?.byTask;
    if (!raw || typeof raw !== 'object') {
        return null;
    }
    const rows: { name: string; minutes: number }[] = [];
    for (const [name, value] of Object.entries(raw)) {
        const minutes = positive(value);
        if (minutes === null || name.length === 0) {
            continue;
        }
        rows.push({ name, minutes });
    }
    if (rows.length < 3) {
        return null;
    }
    rows.sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
    return rows.slice(0, 3);
}

function preferredRating(
    review: YearReviewCardSource,
): { system: string; change: number; start: number; current: number; trend: TrendPoint[] } | null {
    const ratings = review.ratings;
    if (!ratings || typeof ratings !== 'object') {
        return null;
    }
    for (const [system, data] of Object.entries(ratings)) {
        if (data?.isPreferred !== true || !text(system)) {
            continue;
        }
        const start = positive(data.startRating);
        const change = positive(data.ratingChange);
        const current = positive(data.currentRating?.value);
        if (start === null || change === null || current === null) {
            return null;
        }
        return { system, change, start, current, trend: ratingTrend(data.history) };
    }
    return null;
}

/** The most points the rating line is drawn from. */
const MAX_TREND_POINTS = 60;

/**
 * The rating history as points across the year, each placed by its date.
 * Empty when there are fewer than three dated ratings, which would only draw a straight line.
 */
export function ratingTrend(history: YearReviewCardRating['history']): TrendPoint[] {
    const dated = (history ?? [])
        .map((entry) => ({
            time: Date.parse(text(entry?.date)),
            rating: positive(entry?.rating),
        }))
        .filter(
            (entry): entry is { time: number; rating: number } =>
                Number.isFinite(entry.time) && entry.rating !== null,
        )
        .sort((a, b) => a.time - b.time);
    const first = dated[0];
    const last = dated[dated.length - 1];
    if (!first || !last || dated.length < 3 || last.time <= first.time) {
        return [];
    }
    const step = Math.max(1, Math.ceil(dated.length / (MAX_TREND_POINTS - 1)));
    const kept = dated.filter((_, index) => index % step === 0 || index === dated.length - 1);
    return kept.map((entry) => ({
        at: (entry.time - first.time) / (last.time - first.time),
        rating: entry.rating,
    }));
}

function gameValue(section: { value?: number | null } | null | undefined): number {
    return positive(section?.value) ?? 0;
}

/** Results count unpublished games too, so they add up to the total. */
function gamesFact(
    games: YearReviewGameBreakdown | null | undefined,
): { total: number; win: number; draw: number; loss: number; analysis: number } | null {
    const total = positive(games?.total?.value);
    if (total === null || total < 1) {
        return null;
    }
    return {
        total,
        win: gameValue(games?.win) + (positive(games?.winHidden) ?? 0),
        draw: gameValue(games?.draw) + (positive(games?.drawHidden) ?? 0),
        loss: gameValue(games?.loss) + (positive(games?.lossHidden) ?? 0),
        analysis: gameValue(games?.analysis) + (positive(games?.analysisHidden) ?? 0),
    };
}

function graduationFact(review: YearReviewCardSource): { count: number; cohorts: string[] } | null {
    if (!Array.isArray(review.graduations) || review.graduations.length < 1) {
        return null;
    }
    return {
        count: review.graduations.length,
        cohorts: [...new Set(review.graduations)].sort(compareCohorts),
    };
}

/**
 * The style title, or null when the slide is off, the year is under 10 hours,
 * or the top area is Welcome to the Dojo.
 */
export function memberStyle(
    review: YearReviewCardSource,
    enabled = STYLE_SLIDE_ENABLED,
): StyleFact | null {
    if (!enabled) {
        return null;
    }
    const total = totalMinutes(review);
    if (total === null || total < STYLE_MIN_MINUTES) {
        return null;
    }
    const categories = countedCategories(review);
    const base = shareBase(review);
    const top = categories[0];
    if (!top || base === null) {
        return null;
    }
    const percent = wholePercent(top.minutes, base);
    if (percent >= STYLE_MIN_PERCENT) {
        if (top.key === WELCOME_CATEGORY) {
            return null;
        }
        const match = (
            Object.entries(STYLE_CATEGORY) as [Exclude<StyleId, 'allRounder'>, string][]
        ).find(([, category]) => category === top.key);
        return match ? { id: match[0], percent } : null;
    }
    return { id: 'allRounder', percent };
}

export function fillStyleLine(template: string, percent: number, name: string): string {
    return template.replaceAll('{percent}', String(percent)).replaceAll('{name}', name);
}

export function englishStyleLine(
    id: StyleId,
    percent: number,
    name: string,
    audience: StoryAudience,
): string {
    const copy = STYLE_COPY[id];
    return fillStyleLine(audience === 'owner' ? copy.line : copy.visitorLine, percent, name);
}

/** The slides a review can earn by itself. The run and the clock ride along and are not counted. */
const DATA_ORDER: DataSlideId[] = [
    'time',
    'biggestMonth',
    'focus',
    'topTasks',
    'points',
    'games',
    'rating',
    'graduations',
    'style',
];

/** The data slides this review can show, in story order. Cover and summary are not included. */
export function dataSlideIds(review: YearReviewCardSource): DataSlideId[] {
    const minutes = totalMinutes(review);
    const categories = countedCategories(review);
    const base = shareBase(review);
    const present = new Set<DataSlideId>();
    if (minutes !== null && minutes >= 60) {
        present.add('time');
    }
    if (monthBars(review)) {
        present.add('biggestMonth');
    }
    if (categories.length > 0 && base !== null) {
        present.add('focus');
    }
    if (taskRows(review)) {
        present.add('topTasks');
    }
    if (positive(review.total?.dojoPoints?.total?.value) !== null) {
        present.add('points');
    }
    if (gamesFact(review.total?.games)) {
        present.add('games');
    }
    if (preferredRating(review)) {
        present.add('rating');
    }
    if (graduationFact(review)) {
        present.add('graduations');
    }
    if (memberStyle(review)) {
        present.add('style');
    }
    return DATA_ORDER.filter((id) => present.has(id));
}

export function hasWrapped(review: YearReviewCardSource): boolean {
    return dataSlideIds(review).length >= MIN_WRAPPED_DATA_SLIDES;
}

/** How the card names and colors a training area. */
export interface CardAreaPaint {
    label: (category: string) => string;
    color: (category: string | null) => string;
}

const PLAIN_PAINT: CardAreaPaint = {
    label: (category) => category,
    color: () => '#F7941F',
};

/** The year's training areas as shares of the year, largest first. */
export function cardSplit(
    review: YearReviewCardSource,
    paint: CardAreaPaint = PLAIN_PAINT,
): PostmortemCardShare[] {
    const base = shareBase(review);
    if (base === null) {
        return [];
    }
    return countedCategories(review)
        .slice(0, MAX_AREAS)
        .map((row) => ({
            key: row.key,
            label: paint.label(row.key),
            percent: wholePercent(row.minutes, base),
            share: Math.min(1, row.minutes / base),
            color: paint.color(row.key),
        }));
}

/** Adds the training split and the style line, in the member's voice, to the share card. */
export function attachCardStyle(
    content: PostmortemCardContent,
    review: YearReviewCardSource,
    paint: CardAreaPaint = PLAIN_PAINT,
): PostmortemCardContent {
    const split = cardSplit(review, paint);
    const style = memberStyle(review);
    if (!style) {
        return { ...content, split, style: null };
    }
    return {
        ...content,
        split,
        style: {
            title: STYLE_COPY[style.id].title,
            line: englishStyleLine(style.id, style.percent, content.displayName, 'owner'),
            color: paint.color(styleCategory(style.id)),
            area: styleCategory(style.id),
        },
    };
}

export function monthName(key: string, locale: string): string {
    return new Intl.DateTimeFormat(locale, { month: 'long' }).format(
        new Date(2020, Number(key) - 1, 1),
    );
}

/** Ordered slides. Cover and summary are always present. Data slides appear only when their rule passes. */
export function buildStory(
    review: YearReviewCardSource,
    labels: StoryLabels,
    locale: string,
    extras: StoryExtras = {},
): StorySlide[] {
    const name = text(review.displayName);
    const year = text(review.period);
    const slides: StorySlide[] = [
        {
            id: 'cover',
            name,
            year,
            title:
                labels.audience === 'owner'
                    ? labels.coverOwner({ name, year })
                    : labels.coverVisitor({ name, year }),
        },
    ];

    const minutes = totalMinutes(review);
    if (minutes !== null && minutes >= 60) {
        const percentile = eligiblePercentile(review.total?.minutesSpent);
        slides.push({
            id: 'time',
            minutes,
            value: labels.formatMinutes(minutes),
            sentence: percentile === null ? null : labels.timePercentile(percentile),
        });
    }

    const months = monthBars(review);
    if (months) {
        const month = monthName(months.winner.key, locale);
        const time = labels.formatMinutes(months.winner.minutes);
        slides.push({
            id: 'biggestMonth',
            monthKey: months.winner.key,
            month,
            minutes: months.winner.minutes,
            time,
            sentence: labels.biggestMonth({ month, time }),
            bars: months.bars,
        });
    }

    const run = runMoment(review);
    if (months && run) {
        slides.push({
            id: 'run',
            months: run.months,
            value: formatFloored(locale, run.months, 0),
            label: labels.runLabel(run.months),
            sentence: labels.runSentence({
                from: monthName(run.from, locale),
                to: monthName(run.to, locale),
            }),
            from: run.from,
            to: run.to,
            bars: months.bars,
        });
    }

    const categories = countedCategories(review);
    const base = shareBase(review);
    if (categories.length > 0 && base !== null) {
        const top = categories[0];
        const percent = wholePercent(top.minutes, base);
        const category = labels.formatCategory(top.key);
        const all = categories.slice(0, MAX_AREAS).map((row) => ({
            key: row.key,
            label: labels.formatCategory(row.key),
            minutes: row.minutes,
            percent: wholePercent(row.minutes, base),
        }));
        slides.push({
            id: 'focus',
            categoryKey: top.key,
            category,
            percent,
            sentence: labels.focus({ category, percent }),
            bars: all.slice(0, 3),
            all,
        });
    }

    const tasks = taskRows(review);
    if (tasks) {
        slides.push({
            id: 'topTasks',
            tasks: tasks.map((task) => ({
                name: task.name,
                minutes: task.minutes,
                time: labels.formatMinutes(task.minutes),
            })),
        });
    }

    const points = positive(review.total?.dojoPoints?.total?.value);
    if (points !== null) {
        const percentile = eligiblePercentile(review.total?.dojoPoints);
        slides.push({
            id: 'points',
            points,
            value: formatFloored(locale, points, 1),
            percent: percentile,
            sentence: percentile === null ? null : labels.pointsPercentile(percentile),
        });
    }

    const games = gamesFact(review.total?.games);
    if (games) {
        const stats: GameStat[] = [];
        const add = (id: GameStat['id'], label: string, count: number) => {
            if (count >= 1) {
                stats.push({ id, label, count, value: formatFloored(locale, count, 0) });
            }
        };
        add('win', labels.win, games.win);
        add('draw', labels.draw, games.draw);
        add('loss', labels.loss, games.loss);
        add('analysis', labels.analysis, games.analysis);
        slides.push({
            id: 'games',
            count: games.total,
            total: formatFloored(locale, games.total, 0),
            stats,
        });
    }

    const clock = clockMoment(extras.user);
    if (clock) {
        slides.push({
            id: 'clock',
            pace: clock.pace,
            headline: labels.clockHeadline(clock.pace),
            body: labels.clockBody(clock.pace),
            rating: formatFloored(locale, clock.rating, 0),
            ratingLabel: labels.clockRating,
            games: formatFloored(locale, clock.games, 0),
            gamesLabel: labels.clockGames(clock.games),
        });
    }

    const rating = preferredRating(review);
    if (rating) {
        const system = labels.formatSystem(rating.system);
        slides.push({
            id: 'rating',
            amount: rating.change,
            system,
            trend: rating.trend,
            change: `+${formatFloored(locale, rating.change, 1)}`,
            line: labels.ratingLine({
                system,
                start: formatFloored(locale, rating.start, 1),
                current: formatFloored(locale, rating.current, 1),
            }),
        });
    }

    const graduations = graduationFact(review);
    if (graduations) {
        slides.push({
            id: 'graduations',
            count: graduations.count,
            cohorts: graduations.cohorts,
            sentence: labels.graduations(graduations.count),
        });
    }

    const style = memberStyle(review);
    if (style) {
        slides.push({
            id: 'style',
            styleId: style.id,
            categoryKey: styleCategory(style.id),
            percent: style.percent,
            title: labels.styleTitle(style.id),
            line: labels.styleLine({ id: style.id, percent: style.percent, name }),
        });
    }

    slides.push({ id: 'summary' });
    return slides;
}
