/**
 * The page test harness for /sensei-review. It renders the whole page with the site's edges
 * mocked: auth, router, checkout, the API client, analytics, fonts, matchMedia and
 * IntersectionObserver. Nothing here reaches the network.
 *
 * Each section ticket adds its own file next to this one (`test/<section>.test.tsx`) and
 * imports from here FIRST, so the mocks below are in place before the page loads:
 *
 *     import { member, mocks, renderPage, setViewport } from './harness';
 *
 * Test what a visitor sees and what happens when they click. Do not assert on class names,
 * markup structure, animation timing or scroll positions.
 */
import {
    SubscriptionStatus,
    SubscriptionTier,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { cleanup, render } from '@testing-library/react';
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, vi } from 'vitest';
import { SenseiReviewPage } from '../SenseiReviewPage';

interface Observed {
    callback: IntersectionObserverCallback;
    elements: Set<Element>;
}

const mocks = vi.hoisted(() => ({
    /** Set before rendering: `mocks.auth = { status: 'Authenticated', user: member(...) }`. */
    auth: { status: 'Unauthenticated', user: undefined as object | undefined },
    push: vi.fn(),
    /** router.replace: a move that leaves no step back to this page. */
    replace: vi.fn(),
    /** The prices page's checkout: (tier, interval, { currency, value }). */
    onSubscribe: vi.fn(),
    trackEvent: vi.fn(),
    metaLead: vi.fn(),
    /** axiosService.post, for the lead gate. Resolves by default. */
    post: vi.fn(),
    /** listEvents, for the live calendar. Resolves to no events by default. */
    listEvents: vi.fn(),
    viewport: { width: 1440, height: 900, reducedMotion: false },
    observers: [] as Observed[],
}));

vi.mock('@/components/landing/fonts', () => {
    const font = { style: { fontFamily: 'test-font' } };
    return { anton: font, barlow: font, barlowCondensed: font, eyebrowSx: {}, sectionTitleSx: {} };
});

// A stand-in with the image role and its alt text; no file is loaded in tests.
vi.mock('next/image', () => ({
    default: ({ alt }: { alt: string }) => <span role='img' aria-label={alt} />,
}));

vi.mock('@/components/navigation/Link', () => ({
    Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
        <a href={href}>{children}</a>
    ),
}));

vi.mock('@/auth/Auth', () => ({
    AuthStatus: {
        Loading: 'Loading',
        Authenticated: 'Authenticated',
        Unauthenticated: 'Unauthenticated',
    },
    useAuth: () => mocks.auth,
}));

vi.mock('@/hooks/useRouter', () => ({
    useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
}));

vi.mock('@/api/Request', () => ({ RequestSnackbar: () => null }));

vi.mock('@/api/axiosService', () => ({ axiosService: { post: mocks.post } }));

vi.mock('@/api/eventApi', () => ({ listEvents: mocks.listEvents }));

vi.mock('@/analytics/events', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/analytics/events')>()),
    trackEvent: mocks.trackEvent,
}));

vi.mock('@/analytics/meta', () => ({ metaLead: mocks.metaLead }));

vi.mock('../../(scoreboard)/prices/useOnSubscribe', () => ({
    useOnSubscribe: () => ({
        request: { isLoading: () => false },
        onSubscribe: mocks.onSubscribe,
    }),
}));

/** Answers the media queries the page asks, from `mocks.viewport`. */
function matchMedia(query: string) {
    const { width, height, reducedMotion } = mocks.viewport;
    const size = (name: string) => {
        const found = new RegExp(`\\(${name}:\\s*(\\d+)px\\)`).exec(query);
        return found ? Number(found[1]) : undefined;
    };
    const within = (min: number | undefined, max: number | undefined, value: number) =>
        (min === undefined || value >= min) && (max === undefined || value <= max);
    const matches = query.includes('prefers-reduced-motion')
        ? reducedMotion
        : within(size('min-width'), size('max-width'), width) &&
          within(size('min-height'), size('max-height'), height);
    return {
        matches,
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
    };
}

class TestIntersectionObserver {
    private readonly entry: Observed;
    constructor(callback: IntersectionObserverCallback) {
        this.entry = { callback, elements: new Set() };
        mocks.observers.push(this.entry);
    }
    observe(element: Element) {
        this.entry.elements.add(element);
    }
    unobserve(element: Element) {
        this.entry.elements.delete(element);
    }
    disconnect() {
        this.entry.elements.clear();
    }
}

beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/sensei-review');
    mocks.auth = { status: 'Unauthenticated', user: undefined };
    mocks.viewport = { width: 1440, height: 900, reducedMotion: false };
    mocks.observers.length = 0;
    mocks.post.mockResolvedValue({});
    mocks.listEvents.mockResolvedValue([]);
    vi.stubGlobal('matchMedia', matchMedia);
    vi.stubGlobal('IntersectionObserver', TestIntersectionObserver);
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
});

/** Call before `renderPage()`. Width and height answer min/max media queries. */
export function setViewport(viewport: Partial<typeof mocks.viewport>) {
    mocks.viewport = { ...mocks.viewport, ...viewport };
}

/** Renders the whole page, as a visitor gets it. */
export function renderPage() {
    return render(<SenseiReviewPage />);
}

/**
 * Scrolls things into view: fires every IntersectionObserver the page set up. Pass an element
 * to report only observers watching it (or something inside it).
 */
export function scrollIntoView(within?: Element | null, isIntersecting = true) {
    for (const { callback, elements } of [...mocks.observers]) {
        const entries = [...elements]
            .filter((element) => !within || within.contains(element) || element.contains(within))
            .map((target) => ({
                target,
                isIntersecting,
                intersectionRatio: isIntersecting ? 1 : 0,
            }));
        if (entries.length > 0) {
            callback(entries as unknown as IntersectionObserverEntry[], {} as IntersectionObserver);
        }
    }
}

const stripe = { customerId: 'cus_123' };

/** A logged-in user on a tier. `stripeCustomer` marks a plan billed through Stripe. */
export function member(tier: SubscriptionTier, stripeCustomer = false) {
    return {
        username: 'player',
        subscriptionStatus:
            tier === SubscriptionTier.Free
                ? SubscriptionStatus.NotSubscribed
                : SubscriptionStatus.Subscribed,
        subscriptionTier: tier,
        paymentInfo: stripeCustomer ? stripe : undefined,
    };
}

/**
 * Names that must stay off the page: the sample review's member, opponent and teammates, their
 * ratings and the event. They are stored as digests so this public file does not print them.
 */
const WITHHELD = new Set([
    'ded6ac098e5ef8ab',
    '2aa3bc2c2cc9c22d',
    '8655be1be89d9b1c',
    'b507e9061d0c2bb9',
    'e05c847884728670',
    'd0825c3c84bfe0ca',
    'c582b393e5508428',
    'c699c2458106e300',
    'ae92bee5080ffa35',
    '74896a8024405284',
    'ad3e69e9aa860657',
    '05f514fae7ca5710',
]);

const digest = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 16);

/** The words (or pairs of words) in `text` that name someone from the sample review. */
export function withheldNames(text: string): string[] {
    const words = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
    const pairs = words.slice(1).map((word, index) => `${words[index]} ${word}`);
    return [...words, ...pairs].filter((candidate) => WITHHELD.has(digest(candidate)));
}

/**
 * The copy guardrails every section must pass (spec, "Copy"). Returns what it found, so a
 * test can `expect(copyProblems(text)).toEqual([])`.
 */
export function copyProblems(text: string): string[] {
    const rules: [string, RegExp][] = [
        ['"Join Team"', /Join Team/i],
        ['"your own coach"', /your own coach|your private coach|1-on-1 coach|one-on-one coach/i],
        ['a number of weeks next to "turn"', /\d+\s*weeks?[^.]*turn|turn[^.]*\d+\s*weeks?/i],
        ['an em dash', /—/],
        ['an exclamation point', /!/],
    ];
    return [
        ...rules.filter(([, pattern]) => pattern.test(text)).map(([name]) => name),
        ...withheldNames(text).map(() => 'a name from the sample review'),
    ];
}

export { mocks };
