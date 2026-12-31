import { describe, expect, it } from 'vitest';
import * as courseEditor from './index';

// TypeScript should reject each private import below.
// @ts-expect-error The gateway is private to the session.
export type LeakedGateway = import('./index').CourseGateway;
// @ts-expect-error The stored course enters the public surface only as readCourse's argument.
export type LeakedCourse = import('./index').Course;
// @ts-expect-error The fake server is for tests and the local stub.
export type LeakedServer = import('./index').FakeCourseServer;

describe('the public course editor API', () => {
    it('exports the entry points, the read functions and the store', () => {
        expect(Object.keys(courseEditor).sort()).toEqual([
            'COURSE_KINDS',
            'DEFAULT_OFFERED_MODES',
            'ITEM_MODES',
            'MILESTONE_TEXT_LIMIT',
            'OFFERED_MODES',
            'SECTION_DESCRIPTION_LIMIT',
            'STEP_KINDS',
            'automaticMode',
            'blankGame',
            'canCreateCourse',
            'canEditCourse',
            'canShowMyCourses',
            'chapterModes',
            'completedLessonState',
            'courseStore',
            'deleteCourse',
            'initialLessonState',
            'isEmptyPage',
            'listMyCourses',
            'memberCoursesOpen',
            'newCourse',
            'openCourse',
            'orderedSections',
            'readCourse',
            'readIntro',
            'readLesson',
            'readMoveTexts',
            'readPgnImport',
            'readPreface',
            'reduceLesson',
            'resolvePlan',
            'sameMove',
            'studentStep',
        ]);
    });

    it('exposes only read access to the course store', () => {
        expect(Object.keys(courseEditor.courseStore).sort()).toEqual([
            'load',
            'refresh',
            'subscribe',
        ]);
    });
});
