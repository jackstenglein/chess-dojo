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
        expect(
            normalizeCourseAbout([
                { key: 'introduction', author: ' ', sourceLabel: ' ', sourceUrl: ' ' },
            ]),
        ).toBeUndefined();
    });
    it.each([
        [{ author: ' Paul Morphy ' }, { author: 'Paul Morphy' }],
        [{ sourceLabel: ' Workbook ' }, { sourceLabel: 'Workbook' }],
        [{ sourceUrl: ' https://example.org ' }, { sourceUrl: 'https://example.org' }],
    ])('keeps %o without introduction text and rejects it on other fields', (input, expected) => {
        const about: CourseAbout = [{ key: 'introduction', ...input }];
        expect(invalidCourseAboutField(about)).toBeUndefined();
        expect(normalizeCourseAbout(about)).toEqual([
            { key: 'introduction', ...expected },
            ...defaultCourseAbout().slice(1),
        ]);
        expect(
            invalidCourseAboutField([{ key: 'introduction' }, { key: 'whenToCheck', ...input }]),
        ).toBe('whenToCheck');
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
            {
                key: 'introduction',
                text: '♟'.repeat(320),
                author: '🧩'.repeat(300),
                sourceLabel: '🧩'.repeat(300),
                sourceUrl: 'https://example.org/'.padEnd(2048, 'x'),
            },
            { key: 'steps', steps: Array(4).fill('🧩'.repeat(160)) },
            { key: 'whenToCheck', text: 'x'.repeat(300) },
            { key: 'outcomes', outcomes: Array(5).fill('x'.repeat(160)) },
            {
                key: 'references',
                references: Array(3).fill({ label: 'x'.repeat(300), url: 'https://example.org' }),
            },
        ];
        expect(invalidCourseAboutField(valid)).toBeUndefined();
        expect(normalizeCourseAbout(valid)).toEqual(valid);
        for (const field of [
            { text: 'x'.repeat(321) },
            { author: 'x'.repeat(301) },
            { sourceLabel: 'x'.repeat(301) },
        ])
            expect(invalidCourseAboutField([{ key: 'introduction', ...field }])).toBe(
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
        ]) {
            expect(invalidCourseAboutField([{ key: 'introduction', sourceUrl: url }])).toBe(
                'introduction',
            );
            expect(
                invalidCourseAboutField([
                    { key: 'introduction' },
                    { key: 'references', references: [{ label: 'Book', url }] },
                ]),
            ).toBe('references');
        }
    });
});
