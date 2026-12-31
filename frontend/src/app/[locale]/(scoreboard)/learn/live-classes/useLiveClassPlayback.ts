import { getRecording, viewRecording } from '@/api/liveClassesApi';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    LiveClassRecording,
    SAMPLE_LIVE_CLASS_S3_KEY,
} from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { useCallback, useState } from 'react';

interface PresignedUrlData {
    loading?: boolean;
    url?: string;
}

/**
 * Manages playback state and access control for live class recordings.
 */
export function useLiveClassPlayback() {
    const [playingUrl, setPlayingUrl] = useState<string>();
    const [showUpsell, setShowUpsell] = useState<SubscriptionTier>();
    const [presignedUrls, setPresignedUrls] = useState<Record<string, PresignedUrlData>>({});

    const getPresignedLink = useCallback(
        async (s3Key: string, tier: SubscriptionTier) => {
            if (presignedUrls[s3Key]?.url) {
                return presignedUrls[s3Key]?.url;
            }

            try {
                setPresignedUrls((urls) => ({ ...urls, [s3Key]: { loading: true } }));
                const resp = await getRecording({ s3Key });
                setPresignedUrls((urls) => ({ ...urls, [s3Key]: { url: resp.data.url } }));
                return resp.data.url;
            } catch (_err) {
                setPresignedUrls((urls) => ({ ...urls, [s3Key]: { loading: false } }));
                if (s3Key !== SAMPLE_LIVE_CLASS_S3_KEY) {
                    setShowUpsell(
                        tier === SubscriptionTier.GameReview
                            ? SubscriptionTier.GameReview
                            : SubscriptionTier.Lecture,
                    );
                }
            }
        },
        [presignedUrls],
    );

    const playRecording = useCallback(
        async (recording: LiveClassRecording, tier: SubscriptionTier) => {
            if (recording.url) {
                setPlayingUrl(recording.url);
                // Only for the stats, so the recording plays even if it fails.
                viewRecording({ s3Key: recording.s3Key }).catch(() => undefined);
                return;
            }

            const url = await getPresignedLink(recording.s3Key, tier);
            if (!url) {
                return;
            }
            setPlayingUrl(url);
        },
        [getPresignedLink],
    );

    const isRecordingLoading = (s3Key: string) => presignedUrls[s3Key]?.loading ?? false;

    return {
        playingUrl,
        setPlayingUrl,
        showUpsell,
        setShowUpsell,
        playRecording,
        isRecordingLoading,
    };
}
