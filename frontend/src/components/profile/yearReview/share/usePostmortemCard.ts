'use client';

import { formatTime } from '@/database/requirement';
import { formatRatingSystem } from '@/database/user';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { areaColor } from './areaColor';
import { attachCardStyle } from './buildStory';
import {
    buildPostmortemCard,
    PostmortemCardContent,
    PostmortemCardLabels,
    YearReviewCardSource,
} from './cardModel';
import { clockMoment, MomentUserSource } from './moments';

function cardLabels(
    t: ReturnType<typeof useTranslations<'profile.yearReview.share'>>,
    tRating: ReturnType<typeof useTranslations<'enums.ratingSystem'>>,
    tCommon: ReturnType<typeof useTranslations<'common'>>,
    wrapped: string,
): PostmortemCardLabels {
    return {
        eyebrow: (period) => t('card.eyebrow', { period, wrapped }),
        cohort: (cohort) => t('card.cohort', { cohort }),
        heroRating: t('card.heroRating'),
        heroRatingSub: ({ system, start, current }) =>
            t('card.heroRatingSub', { system, start, current }),
        heroGraduations: (count) => t('card.heroGraduations', { count }),
        heroHours: t('card.heroHours'),
        heroPoints: t('card.heroPoints'),
        rowTime: t('card.rowTime'),
        rowPoints: t('card.rowPoints'),
        rowGames: t('card.rowGames'),
        rowGraduations: t('card.rowGraduations'),
        rowRating: t('card.rowRating'),
        percentilePoints: (percent) => t('card.percentilePoints', { percent }),
        percentileTime: (percent) => t('card.percentileTime', { percent }),
        formatSystem: (system) => formatRatingSystem(system, tRating),
        formatMinutes: (minutes) =>
            formatTime(minutes, (key, values) => {
                if (key === 'timeMinutes') {
                    return tCommon('timeMinutes', { minutes: Number(values?.minutes ?? 0) });
                }
                if (key === 'timeHours') {
                    return tCommon('timeHours', { hours: Number(values?.hours ?? 0) });
                }
                return tCommon('timeHoursMinutes', {
                    hours: Number(values?.hours ?? 0),
                    minutes: Number(values?.minutes ?? 0),
                });
            }),
    };
}

/** `user` is the member's public record. With it the card carries the clock pin. */
export function usePostmortemCard(
    review: YearReviewCardSource,
    user?: MomentUserSource | null,
): PostmortemCardContent | null {
    const t = useTranslations('profile.yearReview.share');
    const tRating = useTranslations('enums.ratingSystem');
    const tCommon = useTranslations('common');
    const tWrapped = useTranslations('wrapped');
    const tCategory = useTranslations('enums.requirementCategory');
    const locale = useLocale();
    const wrapped = tWrapped('name');
    return useMemo(() => {
        const content = buildPostmortemCard(
            review,
            cardLabels(t, tRating, tCommon, wrapped),
            locale,
        );
        if (!content) {
            return null;
        }
        const clock = clockMoment(user);
        const styled = attachCardStyle(content, review, {
            // An area added after these translations were written keeps its own name.
            label: (category) =>
                tCategory.has(category as never) ? tCategory(category as never) : category,
            color: areaColor,
        });
        return {
            ...styled,
            clock: clock
                ? {
                      pace: clock.pace,
                      value:
                          clock.pace === 'fast'
                              ? tWrapped('clock.cardFast')
                              : tWrapped('clock.cardSlow'),
                      label: tWrapped('clock.cardLabel'),
                  }
                : null,
        };
    }, [review, user, t, tRating, tCommon, tCategory, tWrapped, wrapped, locale]);
}
