export const OFFERED_MODES = ['read', 'solve', 'memorize', 'lesson', 'book'] as const;
export type OfferedMode = (typeof OFFERED_MODES)[number];

/** The Reader offers Read and Solve when a course omits offeredModes. */
export const DEFAULT_OFFERED_MODES: readonly OfferedMode[] = ['read', 'solve'];

export const COURSE_KINDS = [
    'games',
    'opening',
    'middlegame',
    'endgame',
    'tactics',
    'lesson',
] as const;
export type CourseKind = (typeof COURSE_KINDS)[number];

export const COURSE_ABOUT_KEYS = [
    'introduction',
    'steps',
    'whenToCheck',
    'outcomes',
    'references',
] as const;
export type CourseAboutKey = (typeof COURSE_ABOUT_KEYS)[number];
export interface CourseReference {
    label: string;
    url?: string;
}
export type CourseAboutField = { title?: string; hidden?: boolean } & (
    | {
          key: 'introduction';
          text?: string;
          author?: string;
          sourceLabel?: string;
          sourceUrl?: string;
      }
    | { key: 'steps'; steps?: string[] }
    | { key: 'whenToCheck'; text?: string }
    | { key: 'outcomes'; outcomes?: string[] }
    | { key: 'references'; references?: CourseReference[] }
);
export type CourseAbout = CourseAboutField[];
export const COURSE_ABOUT_LIMITS = {
    introduction: 320,
    steps: 4,
    step: 160,
    whenToCheck: 300,
    outcomes: 5,
    outcome: 160,
    references: 3,
    label: 300,
    url: 2048,
    title: 100,
} as const;

export function defaultCourseAbout(): CourseAbout {
    return COURSE_ABOUT_KEYS.map((key) => ({ key }));
}

export function isCourseSourceUrl(value: string): boolean {
    try {
        const authority = /^https?:\/\/([^/?#]+)/i.exec(value)?.[1];
        if (!authority || authority.includes('@') || /[\s\\]/u.test(value)) return false;
        return !!new URL(value).hostname;
    } catch {
        return false;
    }
}

function cleanAboutField(field: CourseAboutField): CourseAboutField {
    const title = field.title?.trim();
    const options = { ...(title && { title }), ...(field.hidden && { hidden: true }) };
    switch (field.key) {
        case 'introduction': {
            const text = field.text?.trim();
            const author = field.author?.trim();
            const sourceLabel = field.sourceLabel?.trim();
            const sourceUrl = field.sourceUrl?.trim();
            return {
                key: field.key,
                ...options,
                ...(text && { text }),
                ...(author && { author }),
                ...(sourceLabel && { sourceLabel }),
                ...(sourceUrl && { sourceUrl }),
            };
        }
        case 'whenToCheck': {
            const text = field.text?.trim();
            return { key: field.key, ...options, ...(text && { text }) };
        }
        case 'steps': {
            const steps = field.steps?.map((s) => s.trim()).filter(Boolean);
            return { key: field.key, ...options, ...(steps?.length && { steps }) };
        }
        case 'outcomes': {
            const outcomes = field.outcomes?.map((s) => s.trim()).filter(Boolean);
            return { key: field.key, ...options, ...(outcomes?.length && { outcomes }) };
        }
        case 'references': {
            const references = field.references
                ?.map((ref) => {
                    const url = ref.url?.trim();
                    return { label: ref.label.trim(), ...(url && { url }) };
                })
                .filter((ref) => ref.label || ref.url);
            return { key: field.key, ...options, ...(references?.length && { references }) };
        }
    }
}

export function normalizeCourseAbout(fields?: CourseAbout | null): CourseAbout | undefined {
    if (!fields) return undefined;
    const ordered: CourseAbout = [];
    for (const field of fields) {
        if (COURSE_ABOUT_KEYS.includes(field.key) && !ordered.some((f) => f.key === field.key))
            ordered.push(cleanAboutField(field));
    }
    for (const key of COURSE_ABOUT_KEYS)
        if (!ordered.some((f) => f.key === key)) ordered.push({ key });
    const first = ordered.findIndex((f) => f.key === 'introduction');
    if (first > 0) ordered.unshift(...ordered.splice(first, 1));
    return ordered.some(
        (f, index) => f.key !== COURSE_ABOUT_KEYS[index] || Object.keys(f).length > 1,
    )
        ? ordered
        : undefined;
}

/** Checks question order and each field's schema before normalization. */
export function invalidCourseAboutField(about: CourseAbout): CourseAboutKey | 'fields' | undefined {
    const limit = COURSE_ABOUT_LIMITS;
    const length = (text: string) => Array.from(text.trim()).length;
    const invalidUrl = (value?: string) => {
        const url = value?.trim();
        return !!url && (length(url) > limit.url || !isCourseSourceUrl(url));
    };
    if (
        about.length &&
        (about[0].key !== 'introduction' ||
            about.length > COURSE_ABOUT_KEYS.length ||
            new Set(about.map((f) => f.key)).size !== about.length)
    )
        return 'fields';
    for (const field of about) {
        if (!COURSE_ABOUT_KEYS.includes(field.key)) return 'fields';
        if (field.title && length(field.title) > limit.title) return field.key;
        const allowed = ['key', 'title', 'hidden'];
        if (field.key === 'introduction')
            allowed.push('text', 'author', 'sourceLabel', 'sourceUrl');
        else if (field.key === 'whenToCheck') allowed.push('text');
        else allowed.push(field.key);
        if (Object.keys(field).some((k) => !allowed.includes(k))) return field.key;
        switch (field.key) {
            case 'introduction':
                if (
                    (field.text && length(field.text) > limit.introduction) ||
                    (field.author && length(field.author) > limit.label) ||
                    (field.sourceLabel && length(field.sourceLabel) > limit.label) ||
                    invalidUrl(field.sourceUrl)
                )
                    return field.key;
                break;
            case 'whenToCheck':
                if (field.text && length(field.text) > limit[field.key]) return field.key;
                break;
            case 'steps': {
                const steps = (field.steps ?? []).map((s) => s.trim()).filter(Boolean);
                if (steps.length > limit.steps || steps.some((s) => length(s) > limit.step))
                    return field.key;
                break;
            }
            case 'outcomes': {
                const outcomes = (field.outcomes ?? []).filter((s) => s.trim());
                if (
                    outcomes.length > limit.outcomes ||
                    outcomes.some((s) => length(s) > limit.outcome)
                )
                    return field.key;
                break;
            }
            case 'references': {
                const refs = (field.references ?? []).filter(
                    (ref) => ref.label.trim() || ref.url?.trim(),
                );
                if (
                    refs.length > limit.references ||
                    refs.some(
                        (ref) =>
                            !ref.label.trim() ||
                            length(ref.label) > limit.label ||
                            invalidUrl(ref.url),
                    )
                )
                    return field.key;
                break;
            }
        }
    }
}

export const COURSE_COVER_BYTE_LIMIT = 2 * 1024 * 1024;

export function validCourseCoverDimensions(width: number, height: number): boolean {
    return (
        width > 0 && height > 0 && width <= 8192 && height <= 8192 && width * height <= 16_777_216
    );
}
