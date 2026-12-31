import { getSubscriptionTier, SubscriptionTier, User } from '../database/user';

/** Paid tiers that can be listed on a course's includedTiers. */
export const COURSE_INCLUDED_TIERS = [
    SubscriptionTier.Basic,
    SubscriptionTier.Lecture,
    SubscriptionTier.GameReview,
] as const;

export type CourseIncludedTier = (typeof COURSE_INCLUDED_TIERS)[number];

/** Course fields used by the shared access helpers. */
export interface CourseAccessFields {
    id: string;
    includedTiers?: readonly string[];
    availableForFreeUsers?: boolean;
    liveClassId?: string;
    purchaseIncludesLiveMeetings?: boolean;
    showOnLiveClassesPage?: boolean;
}

/**
 * Returns true if the user's paid subscription tier unlocks the course.
 */
export function courseIncludedForUser(
    course: Pick<CourseAccessFields, 'includedTiers'>,
    user?: Pick<User, 'subscriptionStatus' | 'subscriptionTier'> | null,
): boolean {
    if (!user) {
        return false;
    }
    const tier = getSubscriptionTier(user as User);
    return (course.includedTiers ?? []).includes(tier);
}

/**
 * Returns true if the user may read the course content.
 * Admins always have access. A purchase counts when the course is available to
 * free users or the buyer is subscribed.
 */
export function canAccessCourseContent(
    course: CourseAccessFields,
    user?: Pick<
        User,
        'isAdmin' | 'subscriptionStatus' | 'subscriptionTier' | 'purchasedCourses'
    > | null,
): boolean {
    if (user?.isAdmin) {
        return true;
    }
    if (courseIncludedForUser(course, user)) {
        return true;
    }
    const purchased = !!user?.purchasedCourses?.[course.id];
    if (!purchased) {
        return false;
    }
    const subscribed = getSubscriptionTier(user as User) !== SubscriptionTier.Free;
    return subscribed || !!course.availableForFreeUsers;
}

/**
 * Returns true if the user may join the live meetings of a unified workshop.
 */
export function canJoinWorkshopMeetings(
    course: CourseAccessFields,
    user?: Pick<
        User,
        'isAdmin' | 'subscriptionStatus' | 'subscriptionTier' | 'purchasedCourses'
    > | null,
): boolean {
    if (user?.isAdmin) {
        return true;
    }
    if (courseIncludedForUser(course, user)) {
        return true;
    }
    return !!user?.purchasedCourses?.[course.id] && !!course.purchaseIncludesLiveMeetings;
}

/**
 * Returns true if the workshop should be listed on the live-classes pages.
 * Courses that are not linked to a live class stay hidden from those pages.
 */
export function showWorkshopOnLiveClassesPage(
    course: Pick<CourseAccessFields, 'liveClassId' | 'showOnLiveClassesPage'>,
): boolean {
    return !!course.liveClassId && !!course.showOnLiveClassesPage;
}
