'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { AuthStatus, useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import { getConfig } from '@/config';
import { Check, Download, IosShare, Link as LinkIcon, Replay } from '@mui/icons-material';
import { Box, Button, Stack } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { postmortemCardFileName, PostmortemCardFormat } from './share/cardFile';
import { YearReviewCardSource } from './share/cardModel';
import { MomentUserSource } from './share/moments';
import { CARD_FONTS } from './share/PostmortemCard';
import { renderPostmortemCard } from './share/renderCard';
import { savePostmortemCard } from './share/saveCard';
import { shareLinkOrFile } from './share/shareFile';
import { wrappedShareUrl } from './share/shareUrl';
import { useHydrated } from './share/useHydrated';
import { usePostmortemCard } from './share/usePostmortemCard';
import { DOJO } from './wrapped/tokens';
import {
    bodySx,
    choiceButtonSx,
    condensedSx,
    lineButtonSx,
    mainButtonSx,
    textButtonSx,
} from './wrapped/type';

export function SummarySlide({
    review,
    username,
    year,
    user: member = null,
    onReplay,
}: {
    review: YearReviewCardSource;
    username: string;
    year: string;
    /** The member's public record, for the clock pin on the card. */
    user?: MomentUserSource | null;
    onReplay: () => void;
}) {
    const t = useTranslations('wrapped');
    const tShare = useTranslations('profile.yearReview.share');
    const { user, status } = useAuth();
    const content = usePostmortemCard(review, member);
    const hydrated = useHydrated();
    const [format, setFormat] = useState<PostmortemCardFormat>('story');
    const [copied, setCopied] = useState(false);
    const [saving, setSaving] = useState(false);
    const [preview, setPreview] = useState<{ url: string; format: PostmortemCardFormat } | null>(
        null,
    );
    const owner = status === AuthStatus.Authenticated && user?.username === username;
    const signedIn = status === AuthStatus.Authenticated && !owner;
    const shareUrl = wrappedShareUrl(getConfig().baseUrl, username, year);
    const canShare = hydrated && typeof navigator.share === 'function';
    const period = content?.period || year;

    // The slide shows the image the member will save, in the format they picked.
    useEffect(() => {
        if (!content) {
            return;
        }
        let cancelled = false;
        let url: string | undefined;
        renderPostmortemCard(content, format, CARD_FONTS)
            .then((blob) => {
                if (cancelled) {
                    return;
                }
                url = URL.createObjectURL(blob);
                setPreview({ url, format });
            })
            .catch(() => {
                // The card below stays as the preview.
            });
        return () => {
            cancelled = true;
            if (url) {
                URL.revokeObjectURL(url);
            }
        };
    }, [content, format]);

    const onCopy = async () => {
        try {
            await navigator.clipboard.writeText(shareUrl);
        } catch {
            return;
        }
        trackEvent(EventType.PostmortemShare, { method: 'copy_link', format: undefined, year });
        setCopied(true);
    };

    const draw = async () => {
        if (!content) {
            return undefined;
        }
        const blob = await renderPostmortemCard(content, format, CARD_FONTS);
        return new File([blob], postmortemCardFileName(period, format), { type: 'image/png' });
    };

    const onSave = async () => {
        if (!content) {
            return;
        }
        setSaving(true);
        try {
            const file = await draw();
            if (!file) {
                return;
            }
            await savePostmortemCard(
                file,
                file.name,
                tShare('imageAlt', { name: content.displayName, period }),
            );
            trackEvent(EventType.PostmortemShare, { method: 'image', format, year });
        } catch {
            // The card stays on the slide.
        }
        setSaving(false);
    };

    const onShare = async () => {
        let file: File | undefined;
        try {
            file = await draw();
        } catch {
            file = undefined;
        }
        const outcome = await shareLinkOrFile(
            {
                title: t('coverVisitor', {
                    name: content?.displayName ?? '',
                    year: period,
                }),
                url: shareUrl,
                files: file ? [file] : undefined,
            },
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

    return (
        <Stack data-testid='wrapped-summary' sx={{ width: '100%', height: '100%', minHeight: 0 }}>
            <Box
                sx={{
                    flex: 1,
                    minHeight: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pb: 2.5,
                }}
            >
                {content && preview ? (
                    <Box
                        component='img'
                        key={preview.format}
                        data-testid='wrapped-card-image'
                        src={preview.url}
                        alt={tShare('imageAlt', { name: content.displayName, period })}
                        sx={{
                            display: 'block',
                            maxWidth: '100%',
                            maxHeight: '100%',
                            objectFit: 'contain',
                            border: `1px solid ${DOJO.hairline}`,
                            borderRadius: '8px',
                            aspectRatio: preview.format === 'story' ? '9 / 16' : '4 / 5',
                        }}
                    />
                ) : null}
            </Box>
            <Stack spacing={1.25}>
                {owner ? (
                    <>
                        <Stack direction='row' sx={{ gap: 1.5 }}>
                            {(['story', 'post'] as const).map((option) => (
                                <Button
                                    key={option}
                                    aria-pressed={format === option}
                                    onClick={() => setFormat(option)}
                                    sx={choiceButtonSx(format === option)}
                                >
                                    {option === 'story'
                                        ? tShare('formatStory')
                                        : tShare('formatPost')}
                                </Button>
                            ))}
                        </Stack>
                        <Button
                            onClick={() => void onSave()}
                            disabled={saving || !content}
                            startIcon={<Download />}
                            sx={mainButtonSx}
                        >
                            {tShare('saveImage')}
                        </Button>
                        <Stack direction='row' sx={{ gap: 1.5 }}>
                            {canShare ? (
                                <Button
                                    onClick={() => void onShare()}
                                    startIcon={<IosShare />}
                                    sx={{ ...lineButtonSx, flex: 1 }}
                                >
                                    {tShare('share')}
                                </Button>
                            ) : null}
                            <Button
                                onClick={() => void onCopy()}
                                startIcon={copied ? <Check /> : <LinkIcon />}
                                sx={{ ...lineButtonSx, flex: 1 }}
                            >
                                <span aria-live='polite'>
                                    {copied ? tShare('copied') : tShare('copyLink')}
                                </span>
                            </Button>
                        </Stack>
                    </>
                ) : null}
                {status !== AuthStatus.Loading && !owner && !signedIn ? (
                    <Stack spacing={1.25}>
                        <Box
                            component='h2'
                            sx={{
                                ...condensedSx,
                                color: DOJO.white,
                                fontSize: '1.75rem',
                                textWrap: 'balance',
                            }}
                        >
                            {tShare('visitorTitle', { nextYear: Number(year) + 1 })}
                        </Box>
                        <Box component='p' sx={bodySx}>
                            {tShare('visitorBody')}
                        </Box>
                        <Button component={Link} href='/signup' sx={mainButtonSx}>
                            {tShare('visitorCta')}
                        </Button>
                    </Stack>
                ) : null}
                {signedIn ? (
                    <Button component={Link} href='/wrapped' sx={mainButtonSx}>
                        {t('watchOwn', { wrapped: t('name') })}
                    </Button>
                ) : null}
                <Stack
                    direction='row'
                    sx={{ gap: 3, alignItems: 'center', justifyContent: 'space-between' }}
                >
                    {owner ? (
                        <Button
                            component={Link}
                            href={`/profile/${encodeURIComponent(username)}/postmortem/${encodeURIComponent(year)}`}
                            sx={{ ...textButtonSx, ml: -1 }}
                        >
                            {t('seePostmortem')}
                        </Button>
                    ) : null}
                    <Button
                        onClick={onReplay}
                        startIcon={<Replay />}
                        sx={{ ...textButtonSx, mr: -1 }}
                    >
                        {t('replay')}
                    </Button>
                </Stack>
            </Stack>
        </Stack>
    );
}
