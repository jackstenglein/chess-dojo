import { RUNNER_BOX } from '../wrapped/art';
import { DOJO } from '../wrapped/tokens';
import { PostmortemCardFormat } from './cardFile';
import { PostmortemCardContent, PostmortemCardShare } from './cardModel';
import { fitDisplayName } from './fitText';

/** Anton for headlines and figures, Barlow Condensed for titles, Barlow for reading. */
export type CardFontRole = 'display' | 'title' | 'body';

export type CardMeasure = (text: string, role: CardFontRole, size: number) => number;

export interface PaintText {
    kind: 'text';
    text: string;
    x: number;
    /** The baseline. */
    y: number;
    size: number;
    role: CardFontRole;
    color: string;
}

export interface PaintRect {
    kind: 'rect';
    x: number;
    y: number;
    width: number;
    height: number;
    color: string;
}

export interface PaintDisc {
    kind: 'disc';
    cx: number;
    cy: number;
    radius: number;
    color: string;
}

/** The rabbit or the turtle. `width` is the width of its box. */
export interface PaintRunner {
    kind: 'runner';
    runner: 'rabbit' | 'turtle';
    cx: number;
    cy: number;
    width: number;
}

export interface PaintMark {
    kind: 'mark';
    x: number;
    y: number;
    height: number;
    color: string;
}

export type PaintOp = PaintText | PaintRect | PaintDisc | PaintRunner | PaintMark;

export interface CardLayout {
    width: number;
    height: number;
    safeTop: number;
    safeBottom: number;
    ops: PaintOp[];
}

/** Capital height as a share of the size. Descenders take about a fifth. */
const CAP: Record<CardFontRole, number> = { display: 0.86, title: 0.7, body: 0.7 };
const DESCENT = 0.22;
const MARK_RATIO = 385.44 / 314.15;
const PAD = 72;
const WIDTH = 1080;
const INNER = WIDTH - PAD * 2;
const MIN_DENSITY = 0.6;
const MAX_AREAS = 6;
const MAX_STATS = 3;
/** The smallest type on an image: it reads as 12px on a phone. */
const NOTE = 34;

const FRAME = {
    story: { height: 1920, safeTop: 250, safeBottom: 340 },
    post: { height: 1350, safeTop: 72, safeBottom: 72 },
} as const;

/** The disc runs off the right edge, beside the hero. */
const DISC = { cx: 912, radius: 262 } as const;
/** The hero's words stay clear of the disc. */
const HERO_ROOM = 560;

function fitSize(
    text: string,
    role: CardFontRole,
    size: number,
    maxWidth: number,
    measure: CardMeasure,
    least: number,
): number {
    let fitted = size;
    while (fitted > least && measure(text, role, fitted) > maxWidth) {
        fitted = Math.max(least, Math.round(fitted * 0.97 * 10) / 10);
    }
    return fitted;
}

/** Breaks `text` into as few lines as fit, at one size. */
function wrap(
    text: string,
    role: CardFontRole,
    size: number,
    maxWidth: number,
    measure: CardMeasure,
): string[] {
    const lines: string[] = [];
    for (const word of text.split(/\s+/).filter(Boolean)) {
        const line = lines[lines.length - 1];
        if (line !== undefined && measure(`${line} ${word}`, role, size) <= maxWidth) {
            lines[lines.length - 1] = `${line} ${word}`;
        } else {
            lines.push(word);
        }
    }
    return lines;
}

/** A year range reads with an en dash. */
function typeset(value: string): string {
    return value.replace(/(\d)-(\d)/g, '$1\u2013$2');
}

interface Placed {
    ops: PaintOp[];
    bottom: number;
}

function place(
    content: PostmortemCardContent,
    top: number,
    density: number,
    measure: CardMeasure,
    spare = 0,
): Placed {
    const ops: PaintOp[] = [];
    const groups = content.percentile ? 6 : 5;
    // Spare room goes to the spaces between the groups.
    const gap = (value: number) => Math.round(value * density);
    const between = (value: number) => gap(value) + Math.floor(spare / groups);
    const type = (value: number, least = NOTE) =>
        Math.max(least, Math.round(value * (0.4 + 0.6 * density)));
    let y = top;
    /** Sets a line `space` under the last one and returns its baseline. */
    const line = (
        text: string,
        role: CardFontRole,
        size: number,
        color: string,
        space: number,
    ): number => {
        y += space + size * CAP[role];
        ops.push({ kind: 'text', text, x: PAD, y: Math.round(y), size, role, color });
        return y;
    };

    // The logo.
    const markHeight = type(72, 56);
    const markWidth = markHeight * MARK_RATIO;
    ops.push({ kind: 'mark', x: PAD, y, height: markHeight, color: DOJO.white });
    const logoSize = Math.round(markHeight * 0.75);
    ops.push({
        kind: 'text',
        text: 'ChessDojo',
        x: Math.round(PAD + markWidth + 20),
        y: Math.round(y + markHeight / 2 + (logoSize * CAP.title) / 2),
        size: logoSize,
        role: 'title',
        color: DOJO.white,
    });
    y += markHeight;

    // Whose year it is.
    const nameSize = type(148, 96);
    const name = fitDisplayName(content.displayName.toUpperCase(), INNER, (value, scale) =>
        measure(value, 'display', nameSize * scale),
    );
    if (name.text) {
        line(name.text, 'display', Math.round(nameSize * name.scale), DOJO.white, between(56));
    }
    const titleSize = type(48, 40);
    line(
        content.eyebrow,
        'title',
        fitSize(content.eyebrow, 'title', titleSize, INNER, measure, NOTE),
        DOJO.white,
        gap(30),
    );
    const who = [content.style?.title, content.cohort ? typeset(content.cohort) : null]
        .filter(Boolean)
        .join(', ');
    if (who) {
        line(
            who,
            'body',
            fitSize(who, 'body', type(40), INNER, measure, NOTE),
            DOJO.muted,
            gap(22),
        );
    }

    // The hero: one number, what it counts, and the disc beside them.
    const heroTop = y + between(64);
    y = heroTop;
    const figure = fitSize(content.hero.value, 'display', type(320, 200), HERO_ROOM, measure, 72);
    line(content.hero.value, 'display', figure, DOJO.orange, 0);
    const label = content.hero.label.toUpperCase();
    const labelSize = type(72, 56);
    for (const part of wrap(label, 'display', labelSize, HERO_ROOM, measure)) {
        line(
            part,
            'display',
            fitSize(part, 'display', labelSize, HERO_ROOM, measure, NOTE),
            DOJO.white,
            gap(22),
        );
    }
    if (content.hero.detail) {
        const size = type(38);
        for (const part of wrap(content.hero.detail, 'body', size, HERO_ROOM, measure)) {
            line(part, 'body', size, DOJO.muted, gap(24));
        }
    }
    const discY = Math.round(heroTop + (y - heroTop) * 0.5);
    const radius = Math.round(DISC.radius * (0.55 + 0.45 * density));
    // Drawn first, so the words sit over it.
    const disc: PaintOp[] = [{ kind: 'disc', cx: DISC.cx, cy: discY, radius, color: DOJO.orange }];
    if (content.clock) {
        disc.push({
            kind: 'runner',
            runner: content.clock.pace === 'fast' ? 'rabbit' : 'turtle',
            // The ears come out over the top of the disc.
            cx: DISC.cx - 56,
            cy: Math.round(discY - radius * 0.52),
            width: Math.round(radius * 1.62),
        });
    } else {
        const height = Math.round(radius * 0.92);
        disc.push({
            kind: 'mark',
            x: Math.round(DISC.cx - 12 - (height * MARK_RATIO) / 2),
            y: Math.round(discY - height / 2),
            height,
            color: DOJO.onOrange,
        });
    }
    ops.unshift(...disc);
    y = Math.max(y, discY + radius);
    if (content.percentile) {
        line(
            content.percentile,
            'title',
            fitSize(content.percentile, 'title', type(44, 38), INNER, measure, 26),
            DOJO.white,
            between(36),
        );
    }

    // The year's training as one bar, and its areas named.
    // An area under one percent would be a line that reads "0%".
    const areas = (content.split ?? []).filter((area) => area.percent >= 1).slice(0, MAX_AREAS);
    if (areas.length > 0) {
        y += between(48);
        const height = gap(44);
        placeBar(ops, areas, y, height);
        y += height;
        y = placeLegend(ops, areas, y + gap(16), gap(56), type(36), measure);
    }

    // Two or three more figures on a line of their own.
    const stats = [
        ...content.rows.map((row) => ({ value: row.value, label: row.label })),
        ...(content.clock ? [{ value: content.clock.value, label: content.clock.label }] : []),
    ].slice(0, MAX_STATS);
    if (stats.length > 0) {
        y += between(areas.length > 0 ? 36 : 48);
        ops.push({ kind: 'rect', x: PAD, y, width: INNER, height: 2, color: DOJO.hairline });
        const column = INNER / stats.length;
        const room = column - 28;
        const valueSize = type(68, 52);
        const valueY = Math.round(y + gap(34) + valueSize * CAP.display);
        const labelY = Math.round(valueY + gap(20) + NOTE * CAP.body);
        stats.forEach((stat, index) => {
            const x = Math.round(PAD + column * index);
            ops.push(
                {
                    kind: 'text',
                    text: stat.value,
                    x,
                    y: valueY,
                    size: fitSize(stat.value, 'display', valueSize, room, measure, 28),
                    role: 'display',
                    color: DOJO.white,
                },
                {
                    kind: 'text',
                    text: stat.label,
                    x,
                    y: labelY,
                    size: fitSize(stat.label, 'body', NOTE, room, measure, 24),
                    role: 'body',
                    color: DOJO.muted,
                },
            );
        });
        y = labelY;
    }

    line(content.footer, 'display', type(64, 52), DOJO.orange, between(48));
    return { ops, bottom: y };
}

function placeBar(ops: PaintOp[], areas: PostmortemCardShare[], y: number, height: number) {
    const cut = 4;
    const least = 10;
    const room = INNER - cut * (areas.length - 1);
    const total = areas.reduce((sum, area) => sum + area.share, 0);
    const widths = areas.map((area) => Math.max(least, (area.share / total) * room));
    // What the thin areas took to stay visible comes off the widest one.
    widths[0] -= widths.reduce((sum, width) => sum + width, 0) - room;
    let x = PAD;
    areas.forEach((area, index) => {
        ops.push({ kind: 'rect', x, y, width: widths[index], height, color: area.color });
        x += widths[index] + cut;
    });
}

/** Every area with its part of the year, in two columns. */
function placeLegend(
    ops: PaintOp[],
    areas: PostmortemCardShare[],
    top: number,
    pitch: number,
    size: number,
    measure: CardMeasure,
): number {
    const columnGap = 56;
    const column = (INNER - columnGap) / 2;
    const swatch = 22;
    const indent = swatch + 16;
    const perColumn = Math.ceil(areas.length / 2);
    let bottom = top;
    areas.forEach((area, index) => {
        const x = PAD + (index < perColumn ? 0 : column + columnGap);
        const baseline = Math.round(top + ((index % perColumn) + 1) * pitch);
        const percent = `${area.percent}%`;
        const percentWidth = measure(percent, 'title', size);
        const labelRoom = column - indent - percentWidth - 16;
        ops.push(
            {
                kind: 'rect',
                x,
                y: Math.round(baseline - size * CAP.body * 0.5 - swatch / 2),
                width: swatch,
                height: swatch,
                color: area.color,
            },
            {
                kind: 'text',
                text: area.label,
                x: x + indent,
                y: baseline,
                size: fitSize(area.label, 'body', size, labelRoom, measure, 22),
                role: 'body',
                color: DOJO.white,
            },
            {
                kind: 'text',
                text: percent,
                x: Math.round(x + column - percentWidth),
                y: baseline,
                size,
                role: 'title',
                color: DOJO.white,
            },
        );
        bottom = Math.max(bottom, baseline);
    });
    return bottom;
}

/**
 * Places every shape and every string of the card, left aligned.
 * All of it stays inside the frame's safe area. Only the disc runs past it, off the right edge.
 */
export function layoutPostmortemCard(
    content: PostmortemCardContent,
    format: PostmortemCardFormat,
    measure: CardMeasure,
): CardLayout {
    const frame = FRAME[format];
    const floor = frame.height - frame.safeBottom;

    let density = 1;
    let placed = place(content, frame.safeTop, density, measure);
    while (placed.bottom > floor && density > MIN_DENSITY) {
        density = Math.round((density - 0.02) * 100) / 100;
        placed = place(content, frame.safeTop, density, measure);
    }
    const spare = floor - placed.bottom;
    if (spare > 8) {
        // The address closes the image at the foot of the safe area.
        placed = place(content, frame.safeTop, density, measure, Math.min(spare, 280));
    }
    return {
        width: WIDTH,
        height: frame.height,
        safeTop: frame.safeTop,
        safeBottom: frame.safeBottom,
        ops: placed.ops,
    };
}

/** The box an op paints in. Text needs `measure` for its right edge. */
export function paintBox(
    op: PaintOp,
    measure: CardMeasure,
): { left: number; right: number; top: number; bottom: number } {
    switch (op.kind) {
        case 'text':
            return {
                left: op.x,
                right: op.x + measure(op.text, op.role, op.size),
                top: op.y - op.size * CAP[op.role],
                bottom: op.y + (op.role === 'display' ? 0 : op.size * DESCENT),
            };
        case 'rect':
            return { left: op.x, right: op.x + op.width, top: op.y, bottom: op.y + op.height };
        case 'disc':
            return {
                left: op.cx - op.radius,
                right: op.cx + op.radius,
                top: op.cy - op.radius,
                bottom: op.cy + op.radius,
            };
        case 'runner': {
            const height = (op.width * RUNNER_BOX.height) / RUNNER_BOX.width;
            return {
                left: op.cx - op.width / 2,
                right: op.cx + op.width / 2,
                top: op.cy - height / 2,
                bottom: op.cy + height / 2,
            };
        }
        case 'mark':
            return {
                left: op.x,
                right: op.x + op.height * MARK_RATIO,
                top: op.y,
                bottom: op.y + op.height,
            };
    }
}
