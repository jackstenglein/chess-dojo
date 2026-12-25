import { RUNNER_ART, RUNNER_BOX, RUNNER_FILL, RUNNER_LINE } from '../wrapped/art';
import { DOJO } from '../wrapped/tokens';
import { PostmortemCardFormat } from './cardFile';
import { withCardFallback } from './cardFonts';
import { PostmortemCardContent } from './cardModel';
import { CardFontRole, layoutPostmortemCard, PaintOp, PaintRunner } from './layoutCard';
import { CHESSDOJO_MARK_PATHS, CHESSDOJO_MARK_VIEWBOX } from './mark';

/** The family of each role, as the page loaded it. */
export type PostmortemCardFonts = Record<CardFontRole, string>;

type Context = CanvasRenderingContext2D;

const WEIGHT: Record<CardFontRole, number> = { display: 400, title: 600, body: 400 };
const ROLES: CardFontRole[] = ['display', 'title', 'body'];

function fontCss(role: CardFontRole, size: number, fonts: PostmortemCardFonts): string {
    return `${WEIGHT[role]} ${size}px ${withCardFallback(fonts[role])}`;
}

/** Loads the faces with the letters the image sets, so a name like Šarić is drawn in the same face. */
async function loadFaces(fonts: PostmortemCardFonts, letters: string): Promise<void> {
    await Promise.allSettled(
        ROLES.map((role) => {
            const face = withCardFallback(fonts[role]).split(',')[0]?.trim() ?? 'sans-serif';
            return document.fonts.load(`${WEIGHT[role]} 64px ${face}`, letters);
        }),
    );
}

function drawMark(context: Context, x: number, y: number, height: number, color: string) {
    const scale = height / CHESSDOJO_MARK_VIEWBOX.height;
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    context.fillStyle = color;
    for (const path of CHESSDOJO_MARK_PATHS) {
        context.fill(new Path2D(path));
    }
    context.restore();
}

/** The rabbit or the turtle, from the same paths the story draws. */
function drawRunner(context: Context, op: PaintRunner) {
    const art = RUNNER_ART[op.runner];
    const scale = op.width / RUNNER_BOX.width;
    context.save();
    context.translate(op.cx, op.cy);
    context.rotate(op.runner === 'rabbit' ? (-7 * Math.PI) / 180 : 0);
    context.scale(scale, scale);
    context.translate(-RUNNER_BOX.width / 2, -RUNNER_BOX.height / 2);
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.strokeStyle = DOJO.ink;
    context.lineWidth = RUNNER_LINE;
    for (const cell of art.cells) {
        const path = new Path2D(cell.d);
        context.fillStyle = RUNNER_FILL[cell.tone];
        context.fill(path);
        context.stroke(path);
    }
    for (const line of [...art.lines, ...art.strokes]) {
        context.stroke(new Path2D(line));
    }
    for (const mark of art.marks) {
        context.fillStyle = RUNNER_FILL[mark.tone];
        context.fill(new Path2D(mark.d));
    }
    context.restore();
}

function draw(context: Context, op: PaintOp, fonts: PostmortemCardFonts) {
    switch (op.kind) {
        case 'rect':
            context.fillStyle = op.color;
            context.fillRect(op.x, op.y, op.width, op.height);
            break;
        case 'disc':
            context.fillStyle = op.color;
            context.beginPath();
            context.arc(op.cx, op.cy, op.radius, 0, Math.PI * 2);
            context.fill();
            break;
        case 'runner':
            drawRunner(context, op);
            break;
        case 'mark':
            drawMark(context, op.x, op.y, op.height, op.color);
            break;
        case 'text':
            context.font = fontCss(op.role, op.size, fonts);
            context.fillStyle = op.color;
            context.fillText(op.text, op.x, op.y);
            break;
    }
}

function openCanvas(width: number, height: number): Context {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
        throw new Error('Canvas is not available');
    }
    context.fillStyle = DOJO.ink;
    context.fillRect(0, 0, width, height);
    context.textBaseline = 'alphabetic';
    return context;
}

function toPng(context: Context): Promise<Blob> {
    return new Promise((resolve, reject) => {
        context.canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error('Could not draw the image'))),
            'image/png',
        );
    });
}

/** Draws the card to a PNG blob, in the faces already on the page. */
export async function renderPostmortemCard(
    content: PostmortemCardContent,
    format: PostmortemCardFormat,
    fonts: PostmortemCardFonts,
): Promise<Blob> {
    const words = JSON.stringify(content);
    await loadFaces(fonts, words + words.toUpperCase());

    const probe = openCanvas(1, 1);
    const layout = layoutPostmortemCard(content, format, (text, role, size) => {
        probe.font = fontCss(role, size, fonts);
        return probe.measureText(text).width;
    });
    const context = openCanvas(layout.width, layout.height);
    for (const op of layout.ops) {
        draw(context, op, fonts);
    }
    return toPng(context);
}
