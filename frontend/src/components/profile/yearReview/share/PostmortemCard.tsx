'use client';

import { Box } from '@mui/material';
import { useEffect, useState } from 'react';
import { DOJO } from '../wrapped/tokens';
import { BODY_FAMILY, CONDENSED_FAMILY, DISPLAY_FAMILY } from '../wrapped/type';
import { PostmortemCardFormat } from './cardFile';
import { PostmortemCardContent } from './cardModel';
import { PostmortemCardFonts, renderPostmortemCard } from './renderCard';

const visuallyHidden = {
    position: 'absolute',
    width: 1,
    height: 1,
    overflow: 'hidden',
    clipPath: 'inset(50%)',
    whiteSpace: 'nowrap',
} as const;

/** The families the card is drawn in. */
export const CARD_FONTS: PostmortemCardFonts = {
    display: DISPLAY_FAMILY,
    title: CONDENSED_FAMILY,
    body: BODY_FAMILY,
};

/** What the image says, for a reader who cannot see it. */
export function cardSummary(content: PostmortemCardContent): string {
    const parts = [
        content.displayName,
        content.style?.title,
        `${content.hero.value} ${content.hero.label}`,
        content.hero.detail,
        ...content.rows.map((row) => `${row.value} ${row.label}`),
        content.clock ? `${content.clock.value}, ${content.clock.label}` : null,
        ...(content.split ?? []).map((area) => `${area.label} ${area.percent}%`),
    ];
    return parts.filter((part): part is string => Boolean(part?.trim())).join('. ');
}

/**
 * The share card as page content: the same image the member saves, drawn by `renderCard`.
 * Its figures are also set as text for screen readers.
 */
export function PostmortemCard({
    content,
    label,
    format = 'post',
}: {
    content: PostmortemCardContent;
    label: string;
    format?: PostmortemCardFormat;
}) {
    const [image, setImage] = useState<{ url: string; format: PostmortemCardFormat } | null>(null);

    useEffect(() => {
        let cancelled = false;
        let url: string | undefined;
        renderPostmortemCard(content, format, CARD_FONTS)
            .then((blob) => {
                if (cancelled) {
                    return;
                }
                url = URL.createObjectURL(blob);
                setImage({ url, format });
            })
            .catch(() => {
                // The text of the card stays available below.
            });
        return () => {
            cancelled = true;
            if (url) {
                URL.revokeObjectURL(url);
            }
        };
    }, [content, format]);

    return (
        <Box
            component='figure'
            data-testid='postmortem-card'
            sx={{
                m: 0,
                width: '100%',
                maxWidth: 440,
                aspectRatio: format === 'story' ? '9 / 16' : '4 / 5',
                bgcolor: DOJO.ink,
                border: `1px solid ${DOJO.hairline}`,
                borderRadius: '12px',
                position: 'relative',
                overflow: 'hidden',
            }}
        >
            {image?.format === format ? (
                <Box
                    component='img'
                    src={image.url}
                    alt={label}
                    sx={{ display: 'block', width: '100%', height: '100%' }}
                />
            ) : null}
            <Box component='figcaption' sx={visuallyHidden}>
                {cardSummary(content)}
            </Box>
        </Box>
    );
}
