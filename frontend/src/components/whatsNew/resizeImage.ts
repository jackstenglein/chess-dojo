import { UploadWhatsNewImageRequest } from '@jackstenglein/chess-dojo-common/src/whatsNew/api';

/** The longest side of an uploaded thumbnail, in px. Cards show it at 56px, so this is crisp on any screen. */
export const THUMBNAIL_MAX_SIDE = 256;

/**
 * Returns the size to draw an image at so its longest side is at most maxSide,
 * keeping its aspect ratio. Images that are already small enough keep their size.
 */
export function fitWithin(width: number, height: number, maxSide = THUMBNAIL_MAX_SIDE) {
    const scale = Math.min(1, maxSide / Math.max(width, height));
    return {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
    };
}

/**
 * Shrinks an image file into a small WebP thumbnail (PNG where the browser can't
 * encode WebP), ready to upload.
 */
export async function resizeImageForUpload(file: File): Promise<UploadWhatsNewImageRequest> {
    if (!file.type.startsWith('image/')) {
        throw new Error('Choose an image file');
    }

    const bitmap = await createImageBitmap(file);
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        throw new Error('Could not read the image');
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    let dataUrl = canvas.toDataURL('image/webp', 0.85);
    let contentType: UploadWhatsNewImageRequest['contentType'] = 'image/webp';
    if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = canvas.toDataURL('image/png');
        contentType = 'image/png';
    }
    return { contentType, data: dataUrl.slice(dataUrl.indexOf(',') + 1) };
}
