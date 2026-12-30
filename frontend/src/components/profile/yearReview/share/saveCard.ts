/**
 * Opens the phone share sheet when it accepts files, otherwise downloads the PNG.
 * Copied from the world-championship share card. Importing that module would pull
 * the contest content into this page.
 */
export async function savePostmortemCard(blob: Blob, fileName: string, title: string) {
    const file = new File([blob], fileName, { type: 'image/png' });
    const onPhone = window.matchMedia('(pointer: coarse)').matches;
    if (onPhone && navigator.canShare?.({ files: [file] })) {
        try {
            await navigator.share({ files: [file], title });
            return;
        } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') {
                return;
            }
        }
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
