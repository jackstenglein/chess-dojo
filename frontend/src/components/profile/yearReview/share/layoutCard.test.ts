import { formatTime } from '@/database/requirement';
import { describe, expect, it } from 'vitest';
import { DOJO } from '../wrapped/tokens';
import { attachCardStyle } from './buildStory';
import { postmortemCardFileName, PostmortemCardFormat } from './cardFile';
import { CARD_FONT_FALLBACK, withCardFallback } from './cardFonts';
import {
    buildPostmortemCard,
    PostmortemCardContent,
    PostmortemCardLabels,
    YearReviewCardSource,
} from './cardModel';
import { cardFixtures, cyrillicYear, strongYear } from './cardModel.fixtures';
import {
    CardLayout,
    CardMeasure,
    layoutPostmortemCard,
    paintBox,
    PaintDisc,
    PaintRect,
    PaintRunner,
    PaintText,
} from './layoutCard';

const FORMATS: PostmortemCardFormat[] = ['story', 'post'];
const FAST = { pace: 'fast', value: 'Plays fast', label: 'On the clock' } as const;

function timeLabel(key: string, values?: Record<string, string | number>): string {
    if (key === 'timeMinutes') {
        return `${values?.minutes ?? 0}m`;
    }
    if (key === 'timeHours') {
        return `${values?.hours ?? 0}h`;
    }
    return `${values?.hours ?? 0}h ${values?.minutes ?? 0}m`;
}

function labels(): PostmortemCardLabels {
    return {
        eyebrow: (period) => `Dojo Wrapped ${period}`,
        cohort: (cohort) => `${cohort} cohort`,
        heroRating: 'rating points gained',
        heroRatingSub: ({ system, start, current }) => `${system}: ${start} → ${current}`,
        heroGraduations: (count) => (count === 1 ? 'graduation' : 'graduations'),
        heroHours: 'hours of training',
        heroPoints: 'Dojo points',
        rowTime: 'Time trained',
        rowPoints: 'Dojo points',
        rowGames: 'Games',
        rowGraduations: 'Graduations',
        rowRating: 'Rating',
        percentilePoints: (percent) => `More Dojo points than ${percent}% of active Dojo members`,
        percentileTime: (percent) => `More training time than ${percent}% of active Dojo members`,
        formatSystem: (system) => (system === 'CHESSCOM' ? 'Chess.com Rapid' : system),
        formatMinutes: (minutes) => formatTime(minutes, timeLabel),
    };
}

const measure: CardMeasure = (text, role, size) =>
    Array.from(text).length * size * (role === 'display' ? 0.46 : role === 'title' ? 0.44 : 0.52);

function fixtureReview(name: string): YearReviewCardSource {
    const found = cardFixtures.find((item) => item.name === name);
    if (!found) {
        throw new Error(`Missing fixture ${name}`);
    }
    return found.review;
}

function contentFor(review: YearReviewCardSource): PostmortemCardContent {
    const content = buildPostmortemCard(review, labels(), 'en');
    if (!content) {
        throw new Error('Expected a card');
    }
    return attachCardStyle(content, review);
}

const texts = (layout: CardLayout) =>
    layout.ops.filter((op): op is PaintText => op.kind === 'text');
const said = (layout: CardLayout) => texts(layout).map((op) => op.text);

describe('layoutPostmortemCard', () => {
    it('uses the story and post sizes', () => {
        const content = contentFor(cardFixtures[0].review);
        expect(layoutPostmortemCard(content, 'story', measure)).toMatchObject({
            width: 1080,
            height: 1920,
            safeTop: 250,
            safeBottom: 340,
        });
        expect(layoutPostmortemCard(content, 'post', measure)).toMatchObject({
            width: 1080,
            height: 1350,
            safeTop: 72,
            safeBottom: 72,
        });
    });

    it.each(
        cardFixtures.flatMap(({ name, review }) => [
            { name, review, clock: null },
            { name: `${name} with a clock`, review, clock: FAST },
        ]),
    )('keeps $name inside both frames without overlapping words', ({ review, clock }) => {
        const content = { ...contentFor(review), clock };
        for (const format of FORMATS) {
            const layout = layoutPostmortemCard(content, format, measure);
            const floor = layout.height - layout.safeBottom;
            const boxes = texts(layout).map((op) => ({ op, box: paintBox(op, measure) }));
            for (const op of layout.ops) {
                const box = paintBox(op, measure);
                expect(Object.values(box).every(Number.isFinite)).toBe(true);
                expect(box.bottom, op.kind).toBeLessThanOrEqual(floor + 1);
                expect(box.top, op.kind).toBeGreaterThanOrEqual(layout.safeTop - 1);
                // Only the disc runs off the image, to the right.
                expect(box.left, op.kind).toBeGreaterThanOrEqual(71);
                if (op.kind !== 'disc') {
                    expect(box.right, op.kind).toBeLessThanOrEqual(layout.width);
                }
            }
            for (const { op, box } of boxes) {
                expect(box.right, op.text).toBeLessThanOrEqual(layout.width - 71);
            }
            for (let i = 0; i < boxes.length; i++) {
                for (let j = i + 1; j < boxes.length; j++) {
                    const a = boxes[i].box;
                    const b = boxes[j].box;
                    const overlaps =
                        a.left < b.right - 1 &&
                        b.left < a.right - 1 &&
                        a.top < b.bottom - 1 &&
                        b.top < a.bottom - 1;
                    expect(overlaps, `${boxes[i].op.text} / ${boxes[j].op.text}`).toBe(false);
                }
            }
        }
    });

    it('sets one orange number, and keeps its words off the disc', () => {
        const content = { ...contentFor(strongYear), clock: FAST };
        for (const format of FORMATS) {
            const layout = layoutPostmortemCard(content, format, measure);
            const orange = texts(layout).filter((op) => op.color === DOJO.orange);
            expect(orange.map((op) => op.text)).toEqual([content.hero.value, content.footer]);
            const discs = layout.ops.filter((op): op is PaintDisc => op.kind === 'disc');
            expect(discs).toHaveLength(1);
            const [disc] = discs;
            for (const op of texts(layout)) {
                const box = paintBox(op, measure);
                const x = Math.max(box.left, Math.min(disc.cx, box.right));
                const y = Math.max(box.top, Math.min(disc.cy, box.bottom));
                expect(Math.hypot(x - disc.cx, y - disc.cy), op.text).toBeGreaterThan(disc.radius);
            }
        }
    });

    it('puts the rabbit or the turtle on the disc, and the logo without a clock', () => {
        const content = contentFor(strongYear);
        for (const format of FORMATS) {
            const runner = (clock: PostmortemCardContent['clock']) =>
                layoutPostmortemCard({ ...content, clock }, format, measure).ops.find(
                    (op): op is PaintRunner => op.kind === 'runner',
                )?.runner;
            expect(runner(FAST)).toBe('rabbit');
            expect(runner({ ...FAST, pace: 'slow' })).toBe('turtle');
            expect(runner(null)).toBeUndefined();
            const marks = layoutPostmortemCard(content, format, measure).ops.filter(
                (op) => op.kind === 'mark',
            );
            expect(marks.map((mark) => mark.color).sort()).toEqual(
                [DOJO.onOrange, DOJO.white].sort(),
            );
        }
    });

    it('cuts one bar by the areas of one percent or more, and names each', () => {
        const content = contentFor(strongYear);
        const split = content.split ?? [];
        expect(split.length).toBeGreaterThan(1);
        const thin = split.map((area, index) =>
            index === split.length - 1
                ? { ...area, percent: 0, share: 0.001, color: '#123456' }
                : { ...area, color: `#00000${index}` },
        );
        const layout = layoutPostmortemCard({ ...content, split: thin }, 'post', measure);
        const rects = layout.ops.filter((op): op is PaintRect => op.kind === 'rect');
        expect(rects.some((op) => op.color === '#123456')).toBe(false);
        expect(said(layout)).not.toContain('0%');
        const first = rects.filter((op) => op.color === '#000000');
        // A part of the bar and a swatch beside the name.
        expect(first).toHaveLength(2);
        const bar = rects.filter((op) => op.height === first[0].height && op.y === first[0].y);
        expect(bar).toHaveLength(split.length - 1);
        const last = bar[bar.length - 1];
        expect(last.x + last.width).toBeCloseTo(1080 - 72, 0);
    });

    it('leaves the bar out when the year has no areas', () => {
        const content = { ...contentFor(strongYear), split: [], style: null };
        const layout = layoutPostmortemCard(content, 'story', measure);
        expect(said(layout).some((text) => text.endsWith('%'))).toBe(false);
    });

    it('closes with the address, under everything else', () => {
        const content = contentFor(strongYear);
        for (const format of FORMATS) {
            const layout = layoutPostmortemCard(content, format, measure);
            const all = texts(layout);
            const address = all[all.length - 1];
            expect(address.text).toBe('chessdojo.club');
            for (const op of layout.ops.filter((item) => item !== address)) {
                expect(paintBox(op, measure).bottom).toBeLessThan(paintBox(address, measure).top);
            }
        }
    });

    it('sets a year range with an en dash', () => {
        const layout = layoutPostmortemCard(
            { ...contentFor(strongYear), style: null, cohort: '1900-2000 cohort' },
            'story',
            measure,
        );
        expect(said(layout)).toContain('1900–2000 cohort');
    });

    it('cuts a very long name and keeps a non-Latin one', () => {
        const story = layoutPostmortemCard(contentFor(fixtureReview('large')), 'story', measure);
        const name = texts(story).find((op) => op.text.endsWith('…'));
        expect(name).toBeDefined();
        const cyrillic = layoutPostmortemCard(contentFor(cyrillicYear), 'post', measure);
        expect(said(cyrillic)).toContain('АЛЕКСАНДРА ИВАНОВА');
        const cjk = layoutPostmortemCard(contentFor(fixtureReview('cjk')), 'story', measure);
        expect(said(cjk)).toContain('桜井道子');
    });
});

describe('card fonts and file names', () => {
    it('adds a fallback family after the Latin face', () => {
        expect(CARD_FONT_FALLBACK).toContain('Segoe UI');
        expect(CARD_FONT_FALLBACK).toContain('sans-serif');
        expect(withCardFallback('Anton')).toBe(`Anton, ${CARD_FONT_FALLBACK}`);
    });

    it('names the two files from the period', () => {
        expect(postmortemCardFileName('2025', 'story')).toBe('chessdojo-postmortem-2025-story.png');
        expect(postmortemCardFileName('2025', 'post')).toBe('chessdojo-postmortem-2025-post.png');
    });
});
