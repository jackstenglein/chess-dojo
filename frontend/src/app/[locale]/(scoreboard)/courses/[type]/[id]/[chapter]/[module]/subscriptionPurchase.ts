import {
    COURSE_INCLUDED_TIERS,
    CourseIncludedTier,
} from '@jackstenglein/chess-dojo-common/src/courses/access';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';

/** Paid tiers from a course's includedTiers list, in Core → Workshops → Sensei Review order. */
export function courseIncludedSubscriptionTiers(
    includedTiers?: readonly string[],
): CourseIncludedTier[] {
    return COURSE_INCLUDED_TIERS.filter((tier) => (includedTiers ?? []).includes(tier));
}

/** Price-matrix selling-point keys for a paid subscription tier. */
export function tierBenefitKeys(tier: CourseIncludedTier): string[] {
    switch (tier) {
        case SubscriptionTier.Basic:
            return [
                'coreAllTrainingPlans',
                'coreRatingDashboard',
                'coreFullGameDatabase',
                'coreUnlimitedPuzzles',
                'coreAllOpeningCourses',
                'coreCommunityForum',
            ];
        case SubscriptionTier.Lecture:
            return [
                'lecturesEverythingFromCore',
                'lecturesWeeklyLive',
                'lecturesQandA',
                'lecturesHomework',
                'lecturesRecordings',
            ];
        case SubscriptionTier.GameReview:
            return [
                'gameReviewEverythingFromPrevious',
                'gameReviewPersonalizedReview',
                'gameReviewDirectFeedback',
                'gameReviewRecordings',
            ];
    }
}

/** Price-matrix display-name key for a paid subscription tier. */
export function tierNameKey(tier: CourseIncludedTier): string {
    switch (tier) {
        case SubscriptionTier.Basic:
            return 'coreTierName';
        case SubscriptionTier.Lecture:
            return 'lecturesTierName';
        case SubscriptionTier.GameReview:
            return 'gameReviewTierName';
    }
}
