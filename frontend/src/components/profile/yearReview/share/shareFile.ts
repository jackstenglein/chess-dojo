export interface SharePayload {
    title: string;
    url: string;
    text?: string;
    files?: File[];
}

export type ShareOutcome = 'file' | 'link' | 'unavailable' | 'aborted';

/**
 * Shares the image with the link when the browser can, otherwise the link alone.
 * `aborted` is the visitor closing the sheet. `unavailable` means there is no share sheet.
 */
export async function shareLinkOrFile(
    payload: SharePayload,
    share: ((data: SharePayload) => Promise<void>) | undefined,
    canShare: ((data: SharePayload) => boolean) | undefined,
): Promise<ShareOutcome> {
    if (typeof share !== 'function') {
        return 'unavailable';
    }
    const file = payload.files?.[0];
    let withFile = false;
    if (file && typeof canShare === 'function') {
        try {
            withFile = canShare({
                title: payload.title,
                url: payload.url,
                text: payload.text,
                files: [file],
            });
        } catch {
            withFile = false;
        }
    }
    const data: SharePayload = {
        title: payload.title,
        url: payload.url,
        text: payload.text,
    };
    if (withFile && file) {
        data.files = [file];
    }
    try {
        await share(data);
    } catch {
        return 'aborted';
    }
    return withFile ? 'file' : 'link';
}
