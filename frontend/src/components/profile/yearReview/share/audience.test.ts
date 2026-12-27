import { describe, expect, it } from 'vitest';
import { isPostmortemOwner, postmortemShareAudience } from './audience';

describe('isPostmortemOwner', () => {
    it('matches the route username', () => {
        expect(isPostmortemOwner('ada', 'ada')).toBe(true);
        expect(isPostmortemOwner('ada', 'grace')).toBe(false);
        expect(isPostmortemOwner(undefined, 'ada')).toBe(false);
    });
});

describe('postmortemShareAudience', () => {
    it('is a visitor when nobody is signed in', () => {
        expect(postmortemShareAudience(undefined, 'ada')).toBe('visitor');
        expect(postmortemShareAudience(null, 'ada')).toBe('visitor');
    });

    it('is the owner only when the usernames match', () => {
        expect(postmortemShareAudience({ username: 'ada' }, 'ada')).toBe('owner');
    });

    it('is another member when a different account is signed in', () => {
        expect(postmortemShareAudience({ username: 'grace' }, 'ada')).toBe('member');
        expect(postmortemShareAudience({}, 'ada')).toBe('member');
    });
});
