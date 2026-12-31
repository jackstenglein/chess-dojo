import { describe, expect, it } from 'vitest';
import {
    appendRecordingToCourse,
    courseContainsVideo,
    WorkshopCourseItem,
} from './syncCourseRecording';

const recording = {
    liveClassId: 'class-1',
    date: '2026-03-15',
    url: 'https://www.youtube.com/embed/abc123',
    title: 'Class 1',
};

describe('appendRecordingToCourse', () => {
    it('appends a Latest recordings module', () => {
        const course: WorkshopCourseItem = { type: 'WORKSHOP', id: 'course-1', chapters: [] };
        expect(appendRecordingToCourse(course, recording)).toBe(true);
        expect(course.chapters?.[0].name).toBe('Latest recordings');
        expect(course.chapters?.[0].modules?.[0].id).toBe('class-1/2026-03-15');
        expect(course.chapters?.[0].modules?.[0].videoUrls).toEqual([recording.url]);
    });

    it('skips a YouTube URL that is already in the course', () => {
        const course: WorkshopCourseItem = {
            type: 'WORKSHOP',
            id: 'course-1',
            chapters: [
                {
                    name: 'Week 1',
                    modules: [{ id: 'old', videoUrls: [recording.url] }],
                },
            ],
        };
        expect(courseContainsVideo(course, recording.url)).toBe(true);
        expect(appendRecordingToCourse(course, recording)).toBe(false);
        expect(course.chapters).toHaveLength(1);
    });

    it('is idempotent for the same module id', () => {
        const course: WorkshopCourseItem = { type: 'WORKSHOP', id: 'course-1', chapters: [] };
        expect(appendRecordingToCourse(course, recording)).toBe(true);
        expect(
            appendRecordingToCourse(course, {
                ...recording,
                url: 'https://www.youtube.com/embed/other',
            }),
        ).toBe(false);
    });
});
