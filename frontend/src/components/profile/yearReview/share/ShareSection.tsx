'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { AuthStatus, useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import { getConfig } from '@/config';
import { Check, Download, IosShare, Link as LinkIcon } from '@mui/icons-material';
import { Box, Button, Stack } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { SectionTitle } from '../PageParts';
import { bodySx, choiceButtonSx, condensedSx, lineButtonSx, mainButtonSx } from '../wrapped/type';
import { postmortemShareAudience } from './audience';
import { postmortemCardFileName, PostmortemCardFormat } from './cardFile';
import { YearReviewCardSource } from './cardModel';
import { MomentUserSource } from './moments';
import { CARD_FONTS, PostmortemCard } from './PostmortemCard';
import { renderPostmortemCard } from './renderCard';
import { savePostmortemCard } from './saveCard';
import { shareLinkOrFile } from './shareFile';
import { postmortemShareUrl } from './shareUrl';
import { useHydrated } from './useHydrated';
import { usePostmortemCard } from './usePostmortemCard';

export function ShareSection({
    username,
    year,
    review,
    member = null,
}: {
    username: string;
    year: string;
    review: YearReviewCardSource;
    /** The member's public record, for the rabbit or the turtle on the card. */
    member?: MomentUserSource | null;
}) {
    const t = useTranslations('profile.yearReview.share');
    const { user, status } = useAuth();
    const content = usePostmortemCard(review, member);
    const hydrated = useHydrated();
    const [format, setFormat] = useState<PostmortemCardFormat>('story');
    const [copied, setCopied] = useState(false);
    const [saving, setSaving] = useState(false);
    const copiedTimer = useRef<number>(undefined);

    useEffect(() => () => window.clearTimeout(copiedTimer.current), []);

    if (!content) {
        return null;
    }

    const audience =
        status === AuthStatus.Loading ? 'pending' : postmortemShareAudience(user, username);
    const shareUrl = postmortemShareUrl(getConfig().baseUrl, username, year);
    const canShare = hydrated && typeof navigator.share === 'function';
    const period = content.period || year;
    const imageLabel = t('imageAlt', { name: content.displayName, period });

    const onShare = async () => {
        let file: File | undefined;
        try {
            const blob = await renderPostmortemCard(content, format, CARD_FONTS);
            file = new File([blob], postmortemCardFileName(period, format), { type: 'image/png' });
        } catch {
            file = undefined;
        }
        const outcome = await shareLinkOrFile(
            { title: t('titleOwner', { period }), url: shareUrl, files: file ? [file] : undefined },
            typeof navigator.share === 'function' ? (data) => navigator.share(data) : undefined,
            typeof navigator.canShare === 'function'
                ? (data) => navigator.canShare(data)
                : undefined,
        );
        if (outcome === 'file' || outcome === 'link') {
            trackEvent(EventType.PostmortemShare, {
                method: 'native',
                format: outcome === 'file' ? format : undefined,
                year,
            });
        }
    };

    const onCopy = async () => {
        try {
            await navigator.clipboard.writeText(shareUrl);
        } catch {
            return;
        }
        trackEvent(EventType.PostmortemShare, { method: 'copy_link', format: undefined, year });
        setCopied(true);
        window.clearTimeout(copiedTimer.current);
        copiedTimer.current = window.setTimeout(() => setCopied(false), 2500);
    };

    const onSave = async () => {
        setSaving(true);
        try {
            const blob = await renderPostmortemCard(content, format, CARD_FONTS);
            await savePostmortemCard(blob, postmortemCardFileName(period, format), imageLabel);
            trackEvent(EventType.PostmortemShare, { method: 'image', format, year });
        } catch {
            // The card is still on the page if the canvas cannot draw.
        }
        setSaving(false);
    };

    return (
        <Box
            id='postmortem-share'
            component='section'
            data-testid='postmortem-share'
            sx={{
                display: 'grid',
                gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '380px minmax(0, 1fr)' },
                gap: { xs: 4, md: 8 },
                alignItems: 'center',
                scrollMarginTop: 'var(--navbar-height, 80px)',
            }}
        >
            <PostmortemCard content={content} label={imageLabel} format={format} />
            <Stack spacing={3} sx={{ alignItems: 'flex-start', minWidth: 0 }}>
                <SectionTitle>
                    {audience === 'owner'
                        ? t('titleOwner', { period })
                        : t('titleVisitor', { name: content.displayName, period })}
                </SectionTitle>

                {audience === 'owner' ? (
                    <>
                        <Box component='p' sx={{ ...bodySx, fontSize: 18 }}>
                            {t('bodyOwner')}
                        </Box>
                        <Stack direction='row' sx={{ gap: 1.5, width: 1, maxWidth: 380 }}>
                            {(['story', 'post'] as const).map((option) => (
                                <Button
                                    key={option}
                                    aria-pressed={format === option}
                                    onClick={() => setFormat(option)}
                                    sx={choiceButtonSx(format === option)}
                                >
                                    {option === 'story' ? t('formatStory') : t('formatPost')}
                                </Button>
                            ))}
                        </Stack>
                        <Stack direction='row' sx={{ gap: 1.5, flexWrap: 'wrap' }}>
                            <Button
                                loading={saving}
                                loadingPosition='start'
                                onClick={() => void onSave()}
                                startIcon={<Download />}
                                sx={mainButtonSx}
                            >
                                {t('saveImage')}
                            </Button>
                            {canShare ? (
                                <Button
                                    onClick={() => void onShare()}
                                    startIcon={<IosShare />}
                                    sx={{ ...lineButtonSx, minHeight: 52 }}
                                >
                                    {t('share')}
                                </Button>
                            ) : null}
                            <Button
                                onClick={() => void onCopy()}
                                startIcon={copied ? <Check /> : <LinkIcon />}
                                sx={{ ...lineButtonSx, minHeight: 52, minWidth: '9.5rem' }}
                            >
                                <span aria-live='polite'>
                                    {copied ? t('copied') : t('copyLink')}
                                </span>
                            </Button>
                        </Stack>
                    </>
                ) : null}

                {audience === 'visitor' ? (
                    <>
                        <Box>
                            <Box component='h3' sx={{ ...condensedSx, fontSize: 28 }}>
                                {t('visitorTitle', { nextYear: Number(year) + 1 })}
                            </Box>
                            <Box component='p' sx={{ ...bodySx, mt: 1, fontSize: 18 }}>
                                {t('visitorBody')}
                            </Box>
                        </Box>
                        <Button component={Link} href='/signup' sx={mainButtonSx}>
                            {t('visitorCta')}
                        </Button>
                    </>
                ) : null}

                {audience === 'member' ? (
                    <Button component={Link} href='/postmortem' sx={mainButtonSx}>
                        {t('memberCta')}
                    </Button>
                ) : null}

                {audience === 'pending' ? <Box sx={{ minHeight: 52 }} /> : null}
            </Stack>
        </Box>
    );
}
