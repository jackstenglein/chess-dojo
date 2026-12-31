import {
    SubscriptionStatus,
    SubscriptionTier,
    User,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { describe, expect, it } from 'vitest';
import { canAccessLiveClassContent, WorkshopCourse } from './courseAccess';

function user(partial: Partial<User>): User {
    return {
        username: 'u',
        displayName: 'U',
        subscriptionStatus: SubscriptionStatus.NotSubscribed,
        ...partial,
    } as User;
}

const course: WorkshopCourse = {
    type: 'WORKSHOP',
    id: 'course-1',
    name: 'Calculation Training',
    liveClassId: 'class-1',
    includedTiers: [SubscriptionTier.Lecture, SubscriptionTier.GameReview],
    availableForFreeUsers: true,
};

describe('canAccessLiveClassContent', () => {
    it('lets Workshops and Sensei Review watch a unified workshop', () => {
        expect(
            canAccessLiveClassContent(
                user({
                    subscriptionStatus: SubscriptionStatus.Subscribed,
                    subscriptionTier: SubscriptionTier.Lecture,
                }),
                'LECTURE/calc/2026-03-15',
                course,
            ),
        ).toBe(true);
        expect(
            canAccessLiveClassContent(
                user({
                    subscriptionStatus: SubscriptionStatus.Subscribed,
                    subscriptionTier: SubscriptionTier.Basic,
                }),
                'LECTURE/calc/2026-03-15',
                course,
            ),
        ).toBe(false);
    });

    it('lets a purchaser watch when the course is sold to free users', () => {
        expect(
            canAccessLiveClassContent(
                user({ purchasedCourses: { 'course-1': true } }),
                'LECTURE/calc/2026-03-15',
                course,
            ),
        ).toBe(true);
    });

    it('keeps Game Review recordings on the Sensei Review tier', () => {
        expect(
            canAccessLiveClassContent(
                user({
                    subscriptionStatus: SubscriptionStatus.Subscribed,
                    subscriptionTier: SubscriptionTier.Lecture,
                }),
                'GAME_REVIEW/peer/2026-03-15',
                undefined,
            ),
        ).toBe(false);
        expect(
            canAccessLiveClassContent(
                user({
                    subscriptionStatus: SubscriptionStatus.Subscribed,
                    subscriptionTier: SubscriptionTier.GameReview,
                }),
                'GAME_REVIEW/peer/2026-03-15',
                undefined,
            ),
        ).toBe(true);
    });

    it('lets admins watch any recording', () => {
        expect(
            canAccessLiveClassContent(user({ isAdmin: true }), 'LECTURE/calc/2026-03-15', course),
        ).toBe(true);
    });
});
