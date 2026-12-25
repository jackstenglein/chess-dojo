import { describe, expect, it, vi } from 'vitest';
import { shareLinkOrFile } from './shareFile';

const file = new File(['png'], 'card.png', { type: 'image/png' });

describe('shareLinkOrFile', () => {
    it('sends the image and the link when the browser can share files', async () => {
        const share = vi.fn(() => Promise.resolve());
        const canShare = vi.fn(() => true);
        const result = await shareLinkOrFile(
            {
                title: 'Year',
                url: 'https://www.chessdojo.club/profile/ada/wrapped/2026',
                files: [file],
            },
            share,
            canShare,
        );
        expect(result).toBe('file');
        expect(share).toHaveBeenCalledWith(
            expect.objectContaining({
                url: 'https://www.chessdojo.club/profile/ada/wrapped/2026',
                files: [file],
            }),
        );
    });

    it('sends the link alone when files cannot be shared', async () => {
        const share = vi.fn(() => Promise.resolve());
        const result = await shareLinkOrFile(
            { title: 'Year', url: 'https://www.chessdojo.club/x', files: [file] },
            share,
            () => false,
        );
        expect(result).toBe('link');
        expect(share).toHaveBeenCalledWith(expect.not.objectContaining({ files: [file] }));
    });

    it('sends the link when asking about files throws', async () => {
        const share = vi.fn(() => Promise.resolve());
        const result = await shareLinkOrFile(
            { title: 'Year', url: 'https://www.chessdojo.club/x', files: [file] },
            share,
            () => {
                throw new Error('unsupported');
            },
        );
        expect(result).toBe('link');
    });

    it('is aborted when the sheet is closed, and unavailable without a share sheet', async () => {
        const share = vi.fn(() => Promise.reject(new Error('closed')));
        expect(
            await shareLinkOrFile(
                { title: 'Year', url: 'https://www.chessdojo.club/x' },
                share,
                undefined,
            ),
        ).toBe('aborted');
        expect(
            await shareLinkOrFile(
                { title: 'Year', url: 'https://www.chessdojo.club/x' },
                undefined,
                undefined,
            ),
        ).toBe('unavailable');
    });
});
