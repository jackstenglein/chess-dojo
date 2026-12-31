import { Course, CourseType, hasStudentSettings } from '@/database/course';
import { redirect } from '@/i18n/navigation';

/** Old Dojo studies can contain modules and board tools that only the original viewer supports. */
export function redirectReaderCourse(
    params: { locale: string; type: string; id: string },
    course?: Course,
) {
    if (
        params.type === CourseType.Member ||
        (params.type === CourseType.Study && course && hasStudentSettings(course))
    ) {
        redirect({
            href: `/study/course/${params.type}/${encodeURIComponent(params.id)}`,
            locale: params.locale,
        });
    }
}
