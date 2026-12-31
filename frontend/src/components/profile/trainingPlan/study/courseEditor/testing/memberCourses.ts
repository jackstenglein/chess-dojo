import { vi } from 'vitest';

export function allowSubscriberCourses() {
    vi.stubEnv('NEXT_PUBLIC_MEMBER_COURSES', 'subscribers');
    return () => {
        vi.unstubAllEnvs();
    };
}
