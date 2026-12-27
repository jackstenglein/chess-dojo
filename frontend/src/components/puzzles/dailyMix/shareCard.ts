import { MastersCohort } from '@/database/game';
import { cohortIcons } from '@/scoreboard/CohortIcon';
import { DailyMixLevel } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import {
    formatDay,
    formatPlace,
    formatPlayers,
    formatTime,
    LEVEL_TEXT,
    SharedResult,
} from './dailyMixText';

const SIZE = 1080;
const INK = '#0b0b10';
const MUTED = '#a9acb8';
const GOLD = '#e8c272';
/** The glow of the top cohorts, which share a badge. */
const GLOWS: Record<string, string> = {
    '2300-2400': 'silver',
    '2400+': '#fedf53',
    [MastersCohort]: '#22a2f2',
};
export const RIGHT = '#4caf50';
export const WRONG = '#e5484d';

const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        // Badges come from another site, and without this the picture could not be saved.
        image.crossOrigin = 'anonymous';
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Could not load ${src}`));
        image.src = src;
    });

/** Draws a result as a square PNG: the logo, the day and set, who solved it, a box per puzzle, and the numbers. */
export async function drawShareCard(
    { marks, correct, ms, rating, name: player, cohort, rank }: SharedResult,
    date: string,
    level: DailyMixLevel,
    url: string,
    font: string,
): Promise<Blob> {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is not available');
    const badgeUrl = cohort && cohortIcons[cohort];
    const [logo, badge] = await Promise.all([
        loadImage('/static/daily-mix/logo.png'),
        badgeUrl ? loadImage(badgeUrl).catch(() => undefined) : undefined,
    ]);

    context.fillStyle = INK;
    context.fillRect(0, 0, SIZE, SIZE);
    context.drawImage(logo, SIZE / 2 - 90, 36, 180, 180);

    context.textAlign = 'center';
    const text = (
        value: string,
        y: number,
        size: number,
        weight: number,
        color = '#ffffff',
        x = SIZE / 2,
    ) => {
        context.font = `${weight} ${size}px ${font}`;
        context.fillStyle = color;
        context.fillText(value, x, y);
    };
    text('Daily Mix', 296, 78, 700);
    const { name, range } = LEVEL_TEXT[level];
    text(`${formatDay(date)} · ${name} (${range})`, 352, 38, 500, MUTED);

    if (player) {
        const badgeSize = badge ? 76 : 0;
        const space = badge ? 20 : 0;
        const room = SIZE - 120 - badgeSize - space;
        const greeting = `Well done, ${player}`;
        const setSize = (size: number) => {
            context.font = `700 ${size}px ${font}`;
            return context.measureText(greeting).width;
        };
        // Long names are written smaller.
        const wide = setSize(60);
        const width = wide > room ? setSize((60 * room) / wide) : wide;
        const start = (SIZE - width - space - badgeSize) / 2;
        context.fillStyle = GOLD;
        context.textAlign = 'left';
        context.fillText(greeting, start, 456);
        context.textAlign = 'center';
        if (badge) {
            context.save();
            const glow = cohort && GLOWS[cohort];
            if (glow) {
                context.shadowColor = glow;
                context.shadowBlur = 18;
            }
            context.drawImage(badge, start + width + space, 397, badgeSize, badgeSize);
            context.restore();
        }
    }

    const box = 118;
    const gap = 18;
    const columns = marks.length / 2;
    const left = (SIZE - columns * box - (columns - 1) * gap) / 2;
    marks.forEach((ok, i) => {
        const x = left + (i % columns) * (box + gap);
        const y = 516 + Math.floor(i / columns) * (box + gap);
        context.fillStyle = ok ? RIGHT : WRONG;
        context.beginPath();
        if (typeof context.roundRect === 'function') context.roundRect(x, y, box, box, 20);
        else context.rect(x, y, box, box);
        context.fill();
        context.strokeStyle = '#ffffff';
        context.lineWidth = 12;
        context.lineCap = 'round';
        context.lineJoin = 'round';
        const at = (dx: number, dy: number) => [x + box * dx, y + box * dy] as const;
        context.beginPath();
        if (ok) {
            context.moveTo(...at(0.3, 0.52));
            context.lineTo(...at(0.45, 0.67));
            context.lineTo(...at(0.71, 0.36));
        } else {
            context.moveTo(...at(0.34, 0.34));
            context.lineTo(...at(0.66, 0.66));
            context.moveTo(...at(0.66, 0.34));
            context.lineTo(...at(0.34, 0.66));
        }
        context.stroke();
    });

    const numbers = [
        ['Solved', `${correct}/${marks.length}`],
        ['Solve time', formatTime(ms)],
        ['Performance', String(rating)],
        ...(rank ? [[formatPlayers(rank.players), formatPlace(rank.place)]] : []),
    ];
    const width = (SIZE - 100) / numbers.length;
    numbers.forEach(([label, value], i) => {
        const x = 50 + width * (i + 0.5);
        text(value, 886, 76, 700, undefined, x);
        text(label, 936, 34, 500, MUTED, x);
    });
    text(url, 1026, 36, 500, MUTED);

    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error('Could not draw the card'))),
            'image/png',
        );
    });
}
