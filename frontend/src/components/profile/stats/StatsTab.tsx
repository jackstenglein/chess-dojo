import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import {
    getRatingUsername,
    getSystemCurrentRating,
    getSystemStartRating,
    hideRatingUsername,
    RatingSystem,
    User,
} from '@/database/user';
import { isCustom } from '@jackstenglein/chess-dojo-common/src/ratings/ratings';
import { Button, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DrillRatingsCard } from './DrillRatingsCard';
import RatingCard from './RatingCard';
import TacticsScoreCard from './TacticsScoreCard';
import { TimeManagementRatingCard } from './TimeManagementRatingCard';

const REFRESH_COOLDOWN_SECONDS = 60;

interface StatsTabProps {
    user: User;
}

const StatsTab: React.FC<StatsTabProps> = ({ user }) => {
    const t = useTranslations('profile.stats.tab');
    const api = useApi();
    const { user: viewer } = useAuth();
    const [hidden, setHidden] = useState(
        viewer?.enableZenMode && viewer.username === user.username,
    );
    const isOwnProfile = viewer?.username === user.username;
    const preferredRequest = useRequest();

    const [cooldowns, setCooldowns] = useState<Partial<Record<RatingSystem, number>>>({});
    const intervalsRef = useRef<Map<RatingSystem, ReturnType<typeof setInterval>>>(new Map());

    useEffect(() => {
        return () => {
            intervalsRef.current.forEach((id) => clearInterval(id));
        };
    }, []);

    const handleRefresh = useCallback(
        async (targetSystem: RatingSystem) => {
            const ratingsMap: Record<string, unknown> = {};
            for (const rs of Object.values(RatingSystem)) {
                if (user.ratings[rs]) {
                    ratingsMap[rs] = { ...user.ratings[rs] };
                }
            }
            ratingsMap[targetSystem] = {
                ...(ratingsMap[targetSystem] as object),
                currentRating: 0,
            };
            await api.updateUser({ ratings: ratingsMap });

            setCooldowns((prev) => ({ ...prev, [targetSystem]: REFRESH_COOLDOWN_SECONDS }));
            const intervalId = setInterval(() => {
                setCooldowns((prev) => {
                    const remaining = (prev[targetSystem] ?? 0) - 1;
                    if (remaining <= 0) {
                        clearInterval(intervalId);
                        intervalsRef.current.delete(targetSystem);
                        const { [targetSystem]: _, ...rest } = prev;
                        return rest;
                    }
                    return { ...prev, [targetSystem]: remaining };
                });
            }, 1000);
            intervalsRef.current.set(targetSystem, intervalId);
        },
        [api, user.ratings],
    );

    const handleMakePreferred = useCallback(
        async (ratingSystem: RatingSystem) => {
            preferredRequest.onStart();
            try {
                await api.updateUser({ ratingSystem });
                preferredRequest.onSuccess();
            } catch (err) {
                preferredRequest.onFailure(err);
            }
        },
        [api, preferredRequest],
    );

    if (hidden) {
        return (
            <Stack
                spacing={2}
                sx={{
                    alignItems: 'center',
                }}
            >
                <Typography>{t('ratingsHidden')}</Typography>
                <Button onClick={() => setHidden(false)}>{t('viewAnyway')}</Button>
            </Stack>
        );
    }

    const preferredSystem = user.ratingSystem;
    const currentRating = getSystemCurrentRating(user, preferredSystem);
    const startRating = getSystemStartRating(user, preferredSystem);

    return (
        <Stack spacing={4}>
            <RequestSnackbar request={preferredRequest} />

            <RatingCard
                system={preferredSystem}
                cohort={user.dojoCohort}
                username={getRatingUsername(user, preferredSystem)}
                usernameHidden={hideRatingUsername(user, preferredSystem)}
                currentRating={currentRating}
                startRating={startRating}
                isPreferred={true}
                ratingHistory={
                    user.ratingHistories ? user.ratingHistories[preferredSystem] : undefined
                }
                name={user.ratings[preferredSystem]?.name}
                isProvisional={user.ratings[preferredSystem]?.isProvisional}
                joinedAt={user.createdAt}
                onRefresh={
                    isOwnProfile && !isCustom(preferredSystem)
                        ? () => handleRefresh(preferredSystem)
                        : undefined
                }
                refreshCooldown={cooldowns[preferredSystem]}
            />

            {Object.values(RatingSystem).map((rs) => {
                if (rs === preferredSystem) {
                    return null;
                }

                const currentRating = getSystemCurrentRating(user, rs);
                const startRating = getSystemStartRating(user, rs);

                if (currentRating <= 0 && startRating <= 0) {
                    return null;
                }

                return (
                    <RatingCard
                        key={rs}
                        system={rs}
                        cohort={user.dojoCohort}
                        username={getRatingUsername(user, rs)}
                        usernameHidden={hideRatingUsername(user, rs)}
                        currentRating={currentRating}
                        startRating={startRating}
                        isPreferred={user.ratingSystem === rs}
                        ratingHistory={user.ratingHistories ? user.ratingHistories[rs] : undefined}
                        name={user.ratings[rs]?.name}
                        isProvisional={user.ratings[rs]?.isProvisional}
                        joinedAt={user.createdAt}
                        onRefresh={
                            isOwnProfile && !isCustom(rs) ? () => handleRefresh(rs) : undefined
                        }
                        refreshCooldown={cooldowns[rs]}
                        onMakePreferred={isOwnProfile ? () => handleMakePreferred(rs) : undefined}
                    />
                );
            })}

            <TimeManagementRatingCard user={user} />

            <DrillRatingsCard mateInOneRating={user.mateInOneRating} />

            <TacticsScoreCard user={user} />
        </Stack>
    );
};

export default StatsTab;
