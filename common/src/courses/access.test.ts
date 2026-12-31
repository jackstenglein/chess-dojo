import { describe, expect, it } from 'vitest';
import { SubscriptionStatus, SubscriptionTier, User } from '../database/user';
import {
    canAccessCourseContent,
    canJoinWorkshopMeetings,
    courseIncludedForUser,
    showWorkshopOnLiveClassesPage,
} from './access';

function user(partial: Partial<User>): User {
    return {
        username: 'u',
        displayName: 'U',
        subscriptionStatus: SubscriptionStatus.NotSubscribed,
        ...partial,
    } as User;
}

const workshop = {
    id: 'course-1',
    includedTiers: [SubscriptionTier.Lecture, SubscriptionTier.GameReview],
    availableForFreeUsers: true,
    liveClassId: 'class-1',
    purchaseIncludesLiveMeetings: false,
    showOnLiveClassesPage: true,
};

describe('courseIncludedForUser', () => {
    it('grants Workshops and Sensei Review, not Core', () => {
        expect(
            courseIncludedForUser(
                workshop,
                user({
                    subscriptionStatus: SubscriptionStatus.Subscribed,
                    subscriptionTier: SubscriptionTier.Lecture,
                }),
            ),
        ).toBe(true);
        expect(
            courseIncludedForUser(
                workshop,
                user({
                    subscriptionStatus: SubscriptionStatus.Subscribed,
                    subscriptionTier: SubscriptionTier.Basic,
                }),
            ),
        ).toBe(false);
    });
});

describe('canAccessCourseContent', () => {
    it('lets a free purchaser read a course sold to free users', () => {
        expect(
            canAccessCourseContent(workshop, user({ purchasedCourses: { 'course-1': true } })),
        ).toBe(true);
    });

    it('blocks a Core subscriber from a Workshops-only course', () => {
        expect(
            canAccessCourseContent(
                workshop,
                user({
                    subscriptionStatus: SubscriptionStatus.Subscribed,
                    subscriptionTier: SubscriptionTier.Basic,
                }),
            ),
        ).toBe(false);
    });
});

describe('canJoinWorkshopMeetings', () => {
    it('does not grant live meetings from a recordings-only purchase', () => {
        expect(
            canJoinWorkshopMeetings(workshop, user({ purchasedCourses: { 'course-1': true } })),
        ).toBe(false);
    });

    it('grants live meetings when the purchase includes them', () => {
        expect(
            canJoinWorkshopMeetings(
                { ...workshop, purchaseIncludesLiveMeetings: true },
                user({ purchasedCourses: { 'course-1': true } }),
            ),
        ).toBe(true);
    });
});

describe('showWorkshopOnLiveClassesPage', () => {
    it('requires both a live class link and the listing flag', () => {
        expect(showWorkshopOnLiveClassesPage(workshop)).toBe(true);
        expect(showWorkshopOnLiveClassesPage({ ...workshop, showOnLiveClassesPage: false })).toBe(
            false,
        );
        expect(showWorkshopOnLiveClassesPage({ showOnLiveClassesPage: true })).toBe(false);
    });
});
