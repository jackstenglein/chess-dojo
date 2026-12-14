import type { CourseAbout } from '@jackstenglein/chess-dojo-common/src/database/course';
import { getSubscriptionStatus } from '@jackstenglein/chess-dojo-common/src/database/user';
import { Position } from './requirement';
import { SubscriptionStatus, User } from './user';

export enum CourseType {
    Opening = 'OPENING',
    Endgame = 'ENDGAME',
    Workshop = 'WORKSHOP',
    Study = 'STUDY',
    /** A course a member writes for themselves and may share with other subscribers. */
    Member = 'MEMBER',
}

/**
 * Course contains the full information for a course. A course is
 * defined as a series of related chapters designed for a specific cohort range.
 */
export interface Course {
    /** The owner of the course. */
    owner: string;

    /** The display name of the owner of the course. */
    ownerDisplayName: string;

    /** The stripe ID of the owner of the course. */
    stripeId: string;

    /** The type of the course. */
    type: CourseType;

    /**
     * The id of the course.
     */
    id: string;

    /**
     * The name of the course.
     */
    name: string;

    /** The description of the course. */
    description: string;

    /** Bullet points describing what's included in the course. */
    whatsIncluded?: string[];

    /**
     * The color the course is designed for.
     */
    color: string;

    /**
     * The cohorts the course is designed for.
     */
    cohorts: string[];

    /**
     * A human-readable range of the cohorts the course applies to (Ex: 1200-1800).
     */
    cohortRange: string;

    /**
     * Whether the course is included with a training-plan subscription.
     */
    includedWithSubscription: boolean;

    /** Whether the course is available for free-tier users. */
    availableForFreeUsers: boolean;

    /**
     * The options to purchase the course.
     */
    purchaseOptions?: CoursePurchaseOption[];

    /**
     * The list of chapters included in the course.
     */
    chapters?: Chapter[];

    /** The thumbnail image of the course. */
    imageUrl?: string;

    /** Reader cover stored by the dedicated image endpoint. */
    coverUrl?: string;
    about?: CourseAbout;

    /**
     * A YouTube URL introducing the course. Shown on the purchase page
     * when the viewer does not yet have access.
     */
    videoUrl?: string;

    /**
     * Whether the course is a draft or published. Missing status is treated
     * as published for courses created before this field existed.
     */
    status?: CourseStatus;

    /**
     * Whether to hide the chapter indices in the table of contents.
     */
    hideChapterIndices?: boolean;

    /**
     * Whether to hide the module indices in the table of contents.
     */
    hideModuleIndices?: boolean;

    /**
     * Whether the course's games may be cloned, downloaded or copied as PGN.
     */
    allowExport?: boolean;

    /**
     * The server sets this revision on each save. The client sends the revision it loaded. A
     * conflicting save returns 409. Older courses may have no revision.
     */
    revision?: string;

    /** Default mode for items without their own mode. */
    defaultMode?: string;

    /** Additional modes available to students. An absent list offers Read and Solve. */
    offeredModes?: string[];

    /** Course label, such as tactics. */
    kind?: string;

    /**
     * The editor sets this flag after writing an ID into each item's PGN.
     * New IDs depend on the item's text, regardless of its position.
     */
    itemsKeyed?: boolean;
    milestoneMode?: string;
    /** Server-derived count of readable milestones, included in list responses. */
    milestoneCount?: number;
}

export enum CourseStatus {
    Draft = 'DRAFT',
    Published = 'PUBLISHED',
}

/** Returns true if the course should be visible to non-admin users. */
export function isCoursePublished(course: Course): boolean {
    return !course.status || course.status === CourseStatus.Published;
}

/**
 * Admins can open any course. Other users need a published course they purchased or that their
 * subscription includes. Users without a subscription can open a purchased course only if it
 * allows free users.
 */
export function canOpenCourse(user: User | undefined, course: Course): boolean {
    if (user?.isAdmin) {
        return true;
    }
    if (!isCoursePublished(course)) {
        return false;
    }
    const subscribed = getSubscriptionStatus(user) === SubscriptionStatus.Subscribed;
    if (!course.availableForFreeUsers && !subscribed) {
        return false;
    }
    if (subscribed && course.includedWithSubscription) {
        return true;
    }
    return Boolean(user?.purchasedCourses?.[course.id]);
}

export function isCourseAuthorOrAdmin(
    user: User | undefined,
    course: Pick<Course, 'owner'>,
): boolean {
    return !!user && (user.isAdmin || user.username === course.owner);
}

export function canExportCourse(
    user: User | undefined,
    course: Pick<Course, 'owner' | 'allowExport'>,
): boolean {
    return !!course.allowExport || isCourseAuthorOrAdmin(user, course);
}

export function hasStudentSettings(course: Pick<Course, 'allowExport' | 'offeredModes'>): boolean {
    return course.allowExport != null || course.offeredModes != null;
}

export function isNonblankCourseText(value: unknown): value is string {
    return typeof value === 'string' && value.trim() !== '';
}

/** A section groups readable PGNs across all its modules, including legacy module types. */
export function countCourseMilestones(course: {
    milestoneMode?: string;
    chapters?: ({ modules?: ({ pgns?: string[] | null } | null)[] | null } | null)[] | null;
}): number {
    if (course.milestoneMode !== 'chapter' && course.milestoneMode !== 'section') return 0;
    let count = 0;
    for (const chapter of course.chapters ?? []) {
        for (const courseModule of chapter?.modules ?? []) {
            const pgns = courseModule?.pgns ?? [];
            if (course.milestoneMode === 'chapter') {
                count += pgns.filter(isNonblankCourseText).length;
            } else if (pgns.some(isNonblankCourseText)) {
                count++;
                break;
            }
        }
    }
    return count;
}

/** A way to purchase a course. */
export interface CoursePurchaseOption {
    /** The name of the purchase option. */
    name: string;

    /** The normal, full-price of the purchase option in cents. */
    fullPrice: number;

    /**
     * The current price of the purchase option in cents. If non-positive,
     * then fullPrice is used instead.
     */
    currentPrice: number;

    /** A list of selling points for the purchase option. */
    sellingPoints?: CourseSellingPoint[];
}

/** A specific selling point for a course. */
export interface CourseSellingPoint {
    /** A short description of the selling point. */
    description: string;

    /** Whether the selling point is included or not. */
    included: boolean;
}

/**
 * Chapter contains the information for a single course chapter.
 */
export interface Chapter {
    milestoneDescription?: string;
    milestoneTasks?: string;
    /**
     * The name of the chapter.
     */
    name: string;

    /**
     * The list of modules within the chapter.
     */
    modules: CourseModule[];
}

/**
 * The possible types of an CourseModule.
 */
export enum CourseModuleType {
    Video = 'VIDEO',
    PgnViewer = 'PGN_VIEWER',
    SparringPositions = 'SPARRING_POSITIONS',
    ModelGames = 'MODEL_GAMES',
    Themes = 'THEMES',
    Exercises = 'EXERCISES',
}

export enum Coach {
    Jesse = 'JESSE',
    Kostya = 'KOSTYA',
    David = 'DAVID',
}

export const coachUrls = {
    [Coach.Jesse]: 'https://chess-dojo-images.s3.amazonaws.com/icons/jesse.png',
    [Coach.Kostya]: 'https://chess-dojo-images.s3.amazonaws.com/icons/kostya.png',
    [Coach.David]: 'https://chess-dojo-images.s3.amazonaws.com/icons/david.png',
};

export const coaches = [Coach.Jesse, Coach.Kostya, Coach.David];

/**
 * A single section within a course.
 */
export interface CourseModule {
    /**
     * The optional id of the module. Used mainly for exercises to persist progress
     * on the exercises.
     */
    id: string;

    /**
     * The name of the module.
     */
    name: string;

    /**
     * The type of the module.
     */
    type: CourseModuleType;

    /**
     * The description of the module.
     */
    description: string;

    /**
     * A body of text that appears after the main content of the module.
     */
    postscript: string;

    /**
     * The URLs of embedded videos, if any exist. Generally used only if
     * type is Video.
     */
    videoUrls?: string[];

    /**
     * A list of PGNs for the module. Generally used only if type is PgnViewer, ModelGames or Exercises.
     */
    pgns?: string[];

    /**
     * The coach to use for Exercises.
     */
    coach: string;

    /**
     * The positions of the module. Generally used only if type is
     * SparringPositions or Themes.
     */
    positions?: Position[];

    /**
     * The default board orientation for the module.
     */
    boardOrientation: 'white' | 'black';
}

/**
 * Returns a display string for a CourseType.
 * @param type The CourseType to display.
 * @returns A display string version of the CourseType.
 */
export function displayCourseType(type: CourseType): string {
    return type[0] + type.substring(1).toLowerCase();
}
