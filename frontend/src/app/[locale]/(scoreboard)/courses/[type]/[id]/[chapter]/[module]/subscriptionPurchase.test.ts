import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { describe, expect, it } from 'vitest';
import {
    courseIncludedSubscriptionTiers,
    tierBenefitKeys,
    tierNameKey,
} from './subscriptionPurchase';

describe('courseIncludedSubscriptionTiers', () => {
    it('keeps Core, Workshops, and Sensei Review in that order', () => {
        expect(
            courseIncludedSubscriptionTiers([
                SubscriptionTier.GameReview,
                SubscriptionTier.Basic,
                SubscriptionTier.Lecture,
            ]),
        ).toEqual([SubscriptionTier.Basic, SubscriptionTier.Lecture, SubscriptionTier.GameReview]);
    });

    it('returns only the tiers listed on the course', () => {
        expect(
            courseIncludedSubscriptionTiers([
                SubscriptionTier.Lecture,
                SubscriptionTier.GameReview,
            ]),
        ).toEqual([SubscriptionTier.Lecture, SubscriptionTier.GameReview]);
    });

    it('returns no tiers when the course is sold separately', () => {
        expect(courseIncludedSubscriptionTiers([])).toEqual([]);
        expect(courseIncludedSubscriptionTiers(undefined)).toEqual([]);
    });
});

describe('tier labels', () => {
    it('uses the pricing-page names and benefits for each paid tier', () => {
        expect(tierNameKey(SubscriptionTier.Basic)).toBe('coreTierName');
        expect(tierBenefitKeys(SubscriptionTier.Basic)).toContain('coreAllOpeningCourses');
        expect(tierNameKey(SubscriptionTier.Lecture)).toBe('lecturesTierName');
        expect(tierBenefitKeys(SubscriptionTier.Lecture)).toContain('lecturesRecordings');
        expect(tierNameKey(SubscriptionTier.GameReview)).toBe('gameReviewTierName');
        expect(tierBenefitKeys(SubscriptionTier.GameReview)).toContain(
            'gameReviewEverythingFromPrevious',
        );
    });
});
