import { runWithAmplifyServerContext } from '@/auth/amplifyServerUtils';
import { fetchAuthSession } from 'aws-amplify/auth/server';
import createIntlMiddleware from 'next-intl/middleware';
import { NextRequest, NextResponse } from 'next/server';
import { COURSE_LANDING_PATH } from './app/[locale]/(scoreboard)/courses/courseLandingPath';
import { embedderPolicyForPath } from './coep/courseCoep';
import { getCourseVideoIndex } from './coep/courseVideoIndex';
import { DEFAULT_LOCALE, LOCALE_PREFIX_REGEX } from './i18n/locales';
import { routing } from './i18n/routing';
import { logger } from './logging/logger';

const intlMiddleware = createIntlMiddleware(routing);

// Under localePrefix: 'as-needed', the default locale is served at bare URLs
// (e.g. '/profile' for en). Non-default locales keep their prefix
// ('/pseudo/profile', '/de/profile'). Without this carve-out we'd emit '/en/...'
// and rely on next-intl to redirect it back to bare — one extra round-trip per
// auth gate or legacy-route redirect.
function buildPath(locale: string, path: string): string {
    if (path.startsWith('http')) return path;
    return locale === DEFAULT_LOCALE ? path : `/${locale}${path}`;
}

/**
 * `new URL(path, request.url)` replaces the path and drops the query, so a
 * redirect would lose `?utm_*`. Copy the original search back when the
 * target does not already have one. A hash on the target stays after the query.
 */
export function destinationKeepingQuery(
    locale: string,
    path: string,
    requestUrl: string,
    search: string,
): URL {
    const url = new URL(buildPath(locale, path), requestUrl);
    if (!url.search) {
        url.search = search;
    }
    return url;
}

const publicPaths = [
    /^\/_next\/.*$/,
    /^\/static\/.*$/,
    /^\/donate$/,
    /^\/help.*/,
    /^\/tournaments$/,
    /^\/tournaments\/liga$/,
    /^\/tournaments\/open-classical$/,
    /^\/tournaments\/open-classical\/info$/,
    /^\/tournaments\/open-classical\/previous$/,
    /^\/courses$/,
    // Sales page. Logged-out visitors and crawlers must get the course HTML,
    // not a redirect to sign-in. Chapter/module URLs stay signed-in only.
    COURSE_LANDING_PATH,
    /^\/learn\/books$/,
    /^\/learn\/ratings$/,
    /^\/learn\/guides$/,
    /^\/learn\/guides\/tactics$/,
    /^\/blog\/?.*$/,
    /^\/coaching$/,
    /^\/dojodigest\/unsubscribe$/,
    /^\/prices$/,
    /^\/clubs$/,
    /^\/games\/.*\/.*$/,
    /^\/profile\/.*\/postmortem\/.*$/,
    /^\/profile\/.*\/wrapped\/.*$/,
    /^\/wrapped$/,
    /^\/calendar.*$/,
    /^\/world-championship$/,
    /^\/world-championship\/live$/,
    /^\/live-classes$/,
    /^\/daily$/,
    /^\/class$/,
    /^\/rush$/,
    /^\/tactics$/,
    /^\/privacy-policy$/,
];

const unauthenticatedPaths = [
    /^\/$/,
    /^\/signin$/,
    /^\/signup$/,
    /^\/verify-email$/,
    /^\/forgot-password$/,
];

const authenticatedRedirects: [RegExp, string][] = [
    [/^\/dojodigest\/unsubscribe$/, '/profile/edit#notifications-email'],
];

export const legacyRoutes = [
    { oldPath: '/books-by-rating', newPath: '/learn/books' },
    { oldPath: '/books', newPath: '/learn/books' },
    { oldPath: '/recommendations', newPath: '/learn/books' },
    { oldPath: '/training', newPath: '/profile' },
    { oldPath: '/home', newPath: '/profile' },
    { oldPath: '/plans-pricing', newPath: '/prices' },
    { oldPath: '/shop', newPath: 'https://www.chessdojo.shop/shop' },
    { oldPath: '/material/bots', newPath: '/material/guides' },
    { oldPath: '/material/live-classes', newPath: '/learn/live-classes' },
    { oldPath: '/material/books', newPath: '/learn/books' },
    { oldPath: '/material/sparring', newPath: '/learn/sparring' },
    { oldPath: '/material/modelgames', newPath: '/learn/modelgames' },
    { oldPath: '/material/memorizegames', newPath: '/learn/memorizegames' },
    { oldPath: '/material/guides', newPath: '/learn/guides' },
    { oldPath: '/material/ratings', newPath: '/learn/ratings' },
    { oldPath: '/classes', newPath: '/class' },
];

/** Short links for campaigns. Unlike legacyRoutes, these keep the query string so UTM tags survive. */
const campaignRoutes: Record<string, string> = {
    '/january': '/live-classes',
};

export async function proxy(request: NextRequest) {
    // next-intl answers a non-default locale with a redirect and the default
    // locale with a rewrite. The rewrite is forwarded onto whatever we return.
    let intlResponse: NextResponse | undefined;
    try {
        intlResponse = intlMiddleware(request);
        // Drop next-intl's Set-Cookie, or a prefixed URL becomes a stored preference.
        intlResponse.headers.delete('set-cookie');
    } catch (error) {
        logger.error?.('next-intl middleware threw; falling through', error);
    }
    if (intlResponse?.headers.get('location')) {
        return intlResponse;
    }

    function redirectKeepingQuery(locale: string, path: string) {
        return NextResponse.redirect(
            destinationKeepingQuery(locale, path, request.url, request.nextUrl.search),
        );
    }

    // Forward next-intl's rewrite header, or Next 404s the bare default-locale URL.
    function forwardIntlHeaders(target: NextResponse): NextResponse {
        if (!intlResponse) return target;
        const headers = intlResponse.headers;
        const rewrite = headers.get('x-middleware-rewrite');
        // Not on redirects: a future Next honouring the header there would double-rewrite.
        if (rewrite && !target.headers.get('location')) {
            target.headers.set('x-middleware-rewrite', rewrite);
        }
        return target;
    }

    // Strip the locale prefix so the matchers below stay locale-agnostic.
    const localeMatch = LOCALE_PREFIX_REGEX.exec(request.nextUrl.pathname);
    const locale = localeMatch?.[1] ?? DEFAULT_LOCALE;
    const pathname = request.nextUrl.pathname.replace(LOCALE_PREFIX_REGEX, '') || '/';

    const response = NextResponse.next();
    // Set before any early return. next.config does not set COEP on document
    // routes, because that header is applied after the proxy and would
    // overwrite this value.
    try {
        response.headers.set(
            'Cross-Origin-Embedder-Policy',
            await embedderPolicyForPath(pathname, getCourseVideoIndex),
        );
    } catch (error) {
        logger.error?.('failed to choose Cross-Origin-Embedder-Policy', error);
        response.headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
    }

    const campaignTarget = campaignRoutes[pathname];
    if (campaignTarget) {
        const target = new URL(buildPath(locale, campaignTarget), request.url);
        target.search = request.nextUrl.search;
        return forwardIntlHeaders(NextResponse.redirect(target));
    }

    for (const path of publicPaths) {
        if (pathname.match(path)) {
            return forwardIntlHeaders(response);
        }
    }

    for (const route of legacyRoutes) {
        if (pathname === route.oldPath) {
            return forwardIntlHeaders(redirectKeepingQuery(locale, route.newPath));
        }
    }

    const authenticated = await runWithAmplifyServerContext({
        nextServerContext: { request, response },
        operation: async (contextSpec) => {
            try {
                const session = await fetchAuthSession(contextSpec);
                return (
                    session.tokens?.accessToken !== undefined &&
                    session.tokens?.idToken !== undefined
                );
            } catch (error) {
                logger.error?.(error);
                return false;
            }
        },
    });

    if (authenticated) {
        for (const [path, redirect] of authenticatedRedirects) {
            if (pathname.match(path)) {
                return forwardIntlHeaders(redirectKeepingQuery(locale, redirect));
            }
        }
    }

    let unauthenticatedPath = false;
    for (const path of unauthenticatedPaths) {
        if (pathname.match(path)) {
            unauthenticatedPath = true;
        }
    }

    if (authenticated !== unauthenticatedPath) {
        return forwardIntlHeaders(response);
    }

    if (authenticated) {
        return forwardIntlHeaders(redirectKeepingQuery(locale, '/profile'));
    }

    // Pass the unprefixed pathname + search so signin's router doesn't
    // double-prefix and the original query string survives the round-trip
    // (e.g. /games/import?source=lichess preserves ?source=lichess).
    // encodeURIComponent preserves '&' and '#' inside the redirect target
    // so the receiving signin route sees the full original path, not a
    // fragment cut off at the first query-string separator.
    const search = request.nextUrl.search;
    return forwardIntlHeaders(
        NextResponse.redirect(
            new URL(
                `${buildPath(locale, '/')}?redirectUri=${encodeURIComponent(pathname + search)}`,
                request.url,
            ),
        ),
    );
}

export const config = {
    matcher: [
        '/((?!api|_next/static|_next/image|static|favicon.ico|manifest.json|opengraph-image.png|twitter-image.png).*)',
    ],
};
