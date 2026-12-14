// Keep permissions and validation in sync with backend/courseService/set/main.go.
import { Course, CourseStatus, CourseType } from '@/database/course';
import { dojoCohorts, SubscriptionStatus, User } from '@/database/user';
import { CourseFamily, CourseSummary } from './model';

export type CourseIdentity = Pick<Course, 'id' | 'owner'> & { type: string };

export interface FamilyRules {
    type: CourseType;

    canEdit(user: User, course: CourseIdentity): boolean;

    canCreate(user: User): boolean;

    /** Build the course ID with a random suffix of 8 to 40 characters from `A-Z a-z 0-9 _ -`. */
    newId(user: Pick<User, 'username'>, suffix: string): string;

    /** Reuse the caller's ID on retries of the first save. */
    blank(user: User, id: string, name: string): Course;

    /** List validation errors for the author. An empty list permits the save. */
    problems(course: Course): string[];

    /** Fill required fields that the author cannot edit before sending the course. */
    completed(course: Course): Course;
}

/** Treat `MEMBER` as personal and all other types, including unknown ones, as Dojo courses. */
export function familyOf(type: string): CourseFamily {
    return type === CourseType.Member ? 'personal' : 'dojo';
}

export function canEditCourse(user: User | undefined, course: CourseIdentity): boolean {
    return !!user && FAMILIES[familyOf(course.type)].canEdit(user, course);
}

export function canCreateCourse(user: User | undefined, family: CourseFamily): boolean {
    return !!user && FAMILIES[family].canCreate(user);
}

/**
 * When member courses are disabled, only admins can preview them. The server checks its own
 * setting in backend/courseService.
 */
export function memberCoursesOpen(): boolean {
    return process.env.NEXT_PUBLIC_MEMBER_COURSES === 'subscribers';
}

/** A former subscriber can still have courses to read or delete. */
export function canShowMyCourses(user: User | undefined): boolean {
    return !!user && (user.isAdmin || memberCoursesOpen());
}

function canWriteAsSubscriber(user: User): boolean {
    return canShowMyCourses(user) && user.subscriptionStatus === SubscriptionStatus.Subscribed;
}

/** The limit the server puts on a member course's name and section names, in characters. */
const MEMBER_TEXT_LIMIT = 100;

function numberedPart(name: string) {
    const match = / \(([1-9]\d*)\)$/.exec(name);
    return match ? { stem: name.slice(0, match.index), number: BigInt(match[1]) } : undefined;
}

/** The catalogue contains the source author's courses, including earlier continuations. */
export function continuationOf(source: Course, courses: CourseSummary[]) {
    const family = familyOf(source.type);
    const names = courses.filter(({ ref }) => ref.id !== source.id).map(({ name }) => name);
    function partName(stem: string, number: bigint) {
        const suffix = ` (${number})`;
        if (family === 'personal')
            stem = Array.from(stem)
                .slice(0, MEMBER_TEXT_LIMIT - suffix.length)
                .join('');
        return stem + suffix;
    }

    const numbered = numberedPart(source.name);
    let stem = source.name;
    if (numbered) {
        if (names.includes(numbered.stem)) stem = numbered.stem;
        else if (family === 'personal') {
            // The suffix may have displaced part of the original course name.
            const parent = names.find((name) => {
                const sibling = numberedPart(name);
                return (
                    (!sibling || partName(numbered.stem, sibling.number) !== name) &&
                    partName(name, numbered.number) === source.name
                );
            });
            if (parent) stem = parent;
        }
    }
    let highest = BigInt(1);
    for (const name of [...names, source.name]) {
        const parsed = numberedPart(name);
        if (
            parsed &&
            parsed.number > highest &&
            partName(stem, parsed.number) === name &&
            name !== stem
        ) {
            highest = parsed.number;
        }
    }
    return (part: number, idSuffix: string): Course => ({
        ...source,
        id: FAMILIES[family].newId({ username: source.owner }, idSuffix),
        name: partName(stem, highest + BigInt(part - 1)),
        status: family === 'dojo' ? CourseStatus.Draft : source.status,
        revision: undefined,
        coverUrl: undefined,
        chapters: [],
    });
}

/** Count Unicode code points to match Go's utf8.RuneCountInString. */
function characters(text: string): number {
    return [...text].length;
}

export const FAMILIES: Record<CourseFamily, FamilyRules> = {
    dojo: {
        type: CourseType.Study,
        // Use the admin form for Dojo course types other than STUDY.
        canEdit: (user, course) => course.type === CourseType.Study && user.isAdmin,
        canCreate: (user) => user.isAdmin,
        newId: (_user, suffix) => suffix,
        blank: (user, id, name) => ({
            type: CourseType.Study,
            id,
            owner: user.username,
            ownerDisplayName: user.displayName,
            stripeId: '',
            name,
            // checkCourse refuses a non-member course without description, cohorts and a range.
            description: name,
            color: 'None',
            cohorts: [...dojoCohorts],
            cohortRange: '0+',
            includedWithSubscription: true,
            availableForFreeUsers: false,
            purchaseOptions: [],
            chapters: [],
            status: CourseStatus.Draft,
        }),
        problems: (course) => (course.name ? [] : ['The course needs a name.']),
        // An initially unnamed course still needs a description for `checkCourse`.
        completed: (course) =>
            course.description ? course : { ...course, description: course.name },
    },
    personal: {
        type: CourseType.Member,
        // A legacy ID can start with someone else's username. Check the owner too.
        canEdit: (user, course) =>
            user.isAdmin ||
            (course.owner === user.username &&
                course.id.startsWith(`${user.username}.`) &&
                canWriteAsSubscriber(user)),
        canCreate: (user) => user.isAdmin || canWriteAsSubscriber(user),
        newId: (user, suffix) => `${user.username}.${suffix}`,
        blank: (user, id, name) => ({
            type: CourseType.Member,
            id,
            owner: user.username,
            ownerDisplayName: user.displayName,
            stripeId: '',
            name,
            description: '',
            color: 'None',
            cohorts: [],
            cohortRange: '',
            includedWithSubscription: false,
            availableForFreeUsers: false,
            chapters: [],
            status: CourseStatus.Draft,
        }),
        problems: (course) => {
            const problems: string[] = [];
            const length = characters(course.name);
            if (length === 0 || length > MEMBER_TEXT_LIMIT) {
                problems.push(`The course needs a name of 1 to ${MEMBER_TEXT_LIMIT} characters.`);
            }
            if (
                (course.chapters ?? []).some((c) => characters(c?.name ?? '') > MEMBER_TEXT_LIMIT)
            ) {
                problems.push(`A section name can have at most ${MEMBER_TEXT_LIMIT} characters.`);
            }
            return problems;
        },
        completed: (course) => course,
    },
};
