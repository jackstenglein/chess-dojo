import { describe, expect, it } from 'vitest';
import { previewReturnPath } from './previewRoute';

describe('previewReturnPath', () => {
    const path = '/study/course/STUDY/showcase-morphy-simulator-part-1/manage';

    it.each([
        path,
        '/study/course/MEMBER/author.personal-123/manage?tab=profile',
        `${path}?task=task-1&tab=contents&scroll=238`,
        `${path}?tab=settings&scroll=0`,
        `${path}?tab=content`,
    ])('accepts a Manage destination %s', (value) => {
        expect(previewReturnPath(value)).toBe(value);
    });

    it.each([
        null,
        '',
        'https://other.invalid' + path,
        '//other.invalid' + path,
        'javascript:alert(1)',
        '/study',
        '/study/course/STUDY/../manage',
        '/study/course/STUDY/abc%2Fdef/manage',
        '/study/course/STUDY/abc\\def/manage',
        '/study/course/INVALID/abc/manage',
        path + '/other',
        path + '#fragment',
        path + '?next=https://other.invalid',
        path + '?tab=settings&tab=profile',
        path + '?tab=unknown',
        path + '?task=%2F%2Fother.invalid',
        path + '?scroll=-12',
    ])('rejects invalid destinations %s', (value) => {
        expect(previewReturnPath(value)).toBeUndefined();
    });
});
