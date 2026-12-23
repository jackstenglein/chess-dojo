import { describe, expect, it } from 'vitest';
import {
    defaultCourseAbout,
    invalidCourseAboutField,
    normalizeCourseAbout,
    type CourseAbout,
} from './course';

describe('course study guide', () => {
    it('omits unanswered default fields', () => {
        expect(normalizeCourseAbout(defaultCourseAbout())).toBeUndefined();
    });
    it('validates the guide and preserves hidden questions, titles and order', () => {
        const ordered: CourseAbout = [
            { key: 'introduction' },
            { key: 'references', title: ' Books ' },
            { key: 'steps', hidden: true },
            { key: 'outcomes' },
            { key: 'whenToCheck' },
        ];
        expect(normalizeCourseAbout(ordered)).toEqual([
            ordered[0],
            { key: 'references', title: 'Books' },
            ...ordered.slice(2),
        ]);
        expect(invalidCourseAboutField(ordered)).toBeUndefined();
        expect(invalidCourseAboutField(ordered.slice(1))).toBe('fields');
        expect(invalidCourseAboutField([...ordered, ordered[0]])).toBe('fields');
        expect(invalidCourseAboutField([{ key: 'introduction', title: 'x'.repeat(101) }])).toBe(
            'introduction',
        );
    });
    it('checks Unicode length limits, list sizes, link labels and URLs', () => {
        const valid: CourseAbout = [
            { key: 'introduction', text: '♟'.repeat(320) },
            { key: 'steps', steps: Array(4).fill('🧩'.repeat(160)) },
            { key: 'whenToCheck', text: 'x'.repeat(300) },
            { key: 'outcomes', outcomes: Array(5).fill('x'.repeat(160)) },
            {
                key: 'references',
                references: Array(3).fill({ label: 'x'.repeat(300), url: 'https://example.org' }),
            },
        ];
        expect(invalidCourseAboutField(valid)).toBeUndefined();
        expect(invalidCourseAboutField([{ key: 'introduction', text: 'x'.repeat(321) }])).toBe(
            'introduction',
        );
        for (const field of [
            { key: 'steps', steps: ['x'.repeat(161)] },
            { key: 'whenToCheck', text: 'x'.repeat(301) },
            { key: 'outcomes', outcomes: Array(6).fill('x') },
            { key: 'references', references: [{ label: '', url: 'https://example.org' }] },
        ] satisfies CourseAbout)
            expect(invalidCourseAboutField([{ key: 'introduction' }, field])).toBe(field.key);
        for (const url of [
            'javascript:alert(1)',
            '//example.org',
            'https://user:pass@example.org',
            'https://example.org/' + 'x'.repeat(2048),
        ])
            expect(
                invalidCourseAboutField([
                    { key: 'introduction' },
                    { key: 'references', references: [{ label: 'Book', url }] },
                ]),
            ).toBe('references');
    });
});
