import { COURSE_COVER_BYTE_LIMIT } from '@jackstenglein/chess-dojo-common/src/database/course';

export const COURSE_COVER_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_EDGE = 768;
const MAX_INPUT_BYTES = 25 * 1024 * 1024;
const MAX_INPUT_EDGE = 16_384;
const MAX_INPUT_PIXELS = 64_000_000;

export class CoverInputLimit extends Error {
    constructor(readonly reason: 'size' | 'dimensions') {
        super(reason);
    }
}

async function validateImageType(file: File) {
    if (!file.size || !COURSE_COVER_TYPES.includes(file.type)) throw new Error('invalid');
    // Image.decode() would also accept an SVG named .png.
    const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const header = String.fromCharCode(...bytes);
    if (
        (file.type === 'image/png' && header.startsWith('\x89PNG\r\n\x1a\n')) ||
        (file.type === 'image/jpeg' && header.startsWith('\xff\xd8\xff')) ||
        (file.type === 'image/webp' && header.startsWith('RIFF') && header.slice(8) === 'WEBP')
    )
        return;
    throw new Error('invalid');
}

function drawSquare(image: HTMLImageElement, side: number, edge: number): Promise<Blob> {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = edge;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('invalid');
    context.imageSmoothingQuality = 'high';
    context.drawImage(
        image,
        (image.naturalWidth - side) / 2,
        (image.naturalHeight - side) / 2,
        side,
        side,
        0,
        0,
        edge,
        edge,
    );
    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                // Browsers without a WebP encoder use PNG. Both formats preserve alpha.
                if (blob?.size && (blob.type === 'image/webp' || blob.type === 'image/png'))
                    resolve(blob);
                else reject(new Error('invalid'));
            },
            'image/webp',
            0.85,
        );
    });
}

/** Only the newly encoded pixels go into the preview and the cover request. */
export async function prepareCourseCover(file: File): Promise<string> {
    if (file.size > MAX_INPUT_BYTES) throw new CoverInputLimit('size');
    await validateImageType(file);
    const source = URL.createObjectURL(file);
    try {
        const image = new Image();
        image.decoding = 'async';
        await new Promise<void>((resolve, reject) => {
            image.onload = () => resolve();
            image.onerror = () => reject(new Error('invalid'));
            image.src = source;
        });
        const { naturalWidth: width, naturalHeight: height } = image;
        if (
            !width ||
            !height ||
            Math.max(width, height) > MAX_INPUT_EDGE ||
            width * height > MAX_INPUT_PIXELS
        )
            throw new CoverInputLimit('dimensions');
        await image.decode();
        const side = Math.min(width, height);
        let output = await drawSquare(image, side, Math.min(side, MAX_EDGE));
        if (output.type === 'image/png' && output.size > COURSE_COVER_BYTE_LIMIT) {
            // A 768 px RGBA image with lots of noise can exceed 2 MiB as a PNG. At 512 px, the raw
            // pixels take 1 MiB.
            output = await drawSquare(image, side, Math.min(side, 512));
        }
        if (output.size > COURSE_COVER_BYTE_LIMIT) throw new Error('invalid');
        return await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () =>
                typeof reader.result === 'string'
                    ? resolve(reader.result)
                    : reject(new Error('invalid'));
            reader.onerror = () => reject(new Error('invalid'));
            reader.readAsDataURL(output);
        });
    } finally {
        URL.revokeObjectURL(source);
    }
}
