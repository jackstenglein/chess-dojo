import { describe, expect, it } from 'vitest';
import { destinationKeepingQuery, legacyRoutes } from './proxy';

const origin = 'https://www.chessdojo.club';

describe('destinationKeepingQuery', () => {
    it('keeps the campaign query on a legacy redirect', () => {
        const url = destinationKeepingQuery(
            'en',
            '/class',
            `${origin}/classes?utm_source=test&utm_medium=qa&utm_campaign=redirect_check`,
            '?utm_source=test&utm_medium=qa&utm_campaign=redirect_check',
        );
        expect(url.pathname).toBe('/class');
        expect(url.searchParams.get('utm_source')).toBe('test');
        expect(url.searchParams.get('utm_medium')).toBe('qa');
        expect(url.searchParams.get('utm_campaign')).toBe('redirect_check');
    });

    it('prefixes a non-default locale and keeps the query', () => {
        const url = destinationKeepingQuery(
            'es',
            '/prices',
            `${origin}/es/plans-pricing?utm_source=newsletter`,
            '?utm_source=newsletter',
        );
        expect(url.pathname).toBe('/es/prices');
        expect(url.searchParams.get('utm_source')).toBe('newsletter');
    });

    it('puts the query before a hash on the target', () => {
        const url = destinationKeepingQuery(
            'en',
            '/profile/edit#notifications-email',
            `${origin}/dojodigest/unsubscribe?utm_source=nl`,
            '?utm_source=nl',
        );
        expect(url.pathname).toBe('/profile/edit');
        expect(url.search).toBe('?utm_source=nl');
        expect(url.hash).toBe('#notifications-email');
    });

    it('leaves an external target query untouched and adds one when missing', () => {
        const withQuery = destinationKeepingQuery(
            'en',
            'https://www.chessdojo.shop/shop?ref=dojo',
            `${origin}/shop?utm_source=test`,
            '?utm_source=test',
        );
        expect(withQuery.href).toBe('https://www.chessdojo.shop/shop?ref=dojo');

        const withoutQuery = destinationKeepingQuery(
            'en',
            'https://www.chessdojo.shop/shop',
            `${origin}/shop?utm_source=test`,
            '?utm_source=test',
        );
        expect(withoutQuery.href).toBe('https://www.chessdojo.shop/shop?utm_source=test');
    });

    it('adds nothing when the request has no query', () => {
        const url = destinationKeepingQuery('en', '/profile', `${origin}/signin`, '');
        expect(url.href).toBe(`${origin}/profile`);
    });
});

describe('legacyRoutes', () => {
    it('sends the plural class URL to the class page', () => {
        expect(legacyRoutes).toContainEqual({ oldPath: '/classes', newPath: '/class' });
    });
});
