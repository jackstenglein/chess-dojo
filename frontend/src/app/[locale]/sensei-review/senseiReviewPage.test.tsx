import { priceDataByCurrency } from '@/upsell/PriceMatrix';
import {
    SubscriptionStatus,
    SubscriptionTier,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { grantClassAccess, hasClassAccess, savePendingCheckout } from '../class/classLead';
import { CLASS_COVERS, REVIEW_TEAMS } from '../class/content';
import {
    COMPARISON,
    FINAL_CTA_ELEMENT_ID,
    JOIN_ELEMENT_ID,
    SENSEI_REVIEW,
    TESTIMONIALS,
    WORKSHOPS,
} from './content';
import { signupCta } from './navCta';
import { Testimonials } from './sections/Testimonials';
import { SenseiReviewPage } from './SenseiReviewPage';

const mocks = vi.hoisted(() => ({
    auth: { status: 'Unauthenticated', user: undefined as object | undefined },
    push: vi.fn(),
    onSubscribe: vi.fn(),
    trackEvent: vi.fn(),
    listEvents: vi.fn(),
}));

vi.mock('@/components/landing/fonts', () => {
    const font = { style: { fontFamily: 'test-font' } };
    return { anton: font, barlow: font, barlowCondensed: font };
});

vi.mock('next/image', () => ({
    // eslint-disable-next-line @next/next/no-img-element
    default: ({ alt }: { alt: string }) => <img alt={alt} />,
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
    useRouter: () => ({ push: mocks.push }),
}));

vi.mock('@/api/Request', () => ({
    RequestSnackbar: () => null,
}));

vi.mock('@/analytics/events', () => ({
    EventType: {
        SenseiReviewJoin: 'sensei_review_join',
        SenseiReviewView: 'sensei_review_view',
        SenseiReviewSample: 'sensei_review_sample',
        ClassLead: 'class_lead',
    },
    trackEvent: mocks.trackEvent,
}));

vi.mock('../(scoreboard)/prices/useOnSubscribe', () => ({
    useOnSubscribe: () => ({
        request: { isLoading: () => false },
        onSubscribe: mocks.onSubscribe,
    }),
}));

// Schedule (ticket 05): the live calendar request.
vi.mock('@/api/eventApi', () => ({ listEvents: mocks.listEvents }));

const stripe = { customerId: 'cus_123' };

beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal(
        'IntersectionObserver',
        class {
            observe() {
                return undefined;
            }
            unobserve() {
                return undefined;
            }
            disconnect() {
                return undefined;
            }
        },
    );
    mocks.auth = { status: 'Unauthenticated', user: undefined };
    mocks.listEvents.mockResolvedValue([]);
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
});

function joinButton() {
    return screen.getAllByRole('button', { name: /Join Sensei Review/ })[0] as HTMLButtonElement;
}

describe('Join Sensei Review', () => {
    it('sends a logged-out visitor to sign up and remembers the plan', () => {
        render(<SenseiReviewPage />);

        fireEvent.click(joinButton());

        expect(mocks.push).toHaveBeenCalledWith('/signup?redirectUri=%2Fsensei-review');
        expect(mocks.onSubscribe).not.toHaveBeenCalled();
        expect(window.localStorage.getItem('classLanding.pendingCheckout')).toContain(
            'GAME_REVIEW',
        );
    });

    it('resumes checkout once after sign up, for the plan and interval picked', async () => {
        savePendingCheckout(SubscriptionTier.GameReview, 'year');
        mocks.auth = { status: 'Authenticated', user: member(SubscriptionTier.Free) };

        const { rerender } = render(<SenseiReviewPage />);
        rerender(<SenseiReviewPage />);

        await waitFor(() => expect(mocks.onSubscribe).toHaveBeenCalledTimes(1));
        expect(mocks.onSubscribe).toHaveBeenCalledWith(SubscriptionTier.GameReview, 'year', {
            currency: 'USD',
            value: 180,
        });
        expect(window.localStorage.getItem('classLanding.pendingCheckout')).toBeNull();
    });

    it('waits while the login state loads', () => {
        mocks.auth = { status: 'Loading', user: undefined };
        render(<SenseiReviewPage />);

        expect(joinButton().disabled).toBe(true);
    });

    it.each([
        ['a free member', member(SubscriptionTier.Free)],
        ['a Core member', member(SubscriptionTier.Basic, true)],
        ['a Workshops member', member(SubscriptionTier.Lecture, true)],
    ])('starts a monthly Sensei Review purchase for %s', (_, user) => {
        mocks.auth = { status: 'Authenticated', user };
        render(<SenseiReviewPage />);

        fireEvent.click(joinButton());

        expect(mocks.onSubscribe).toHaveBeenCalledWith(SubscriptionTier.GameReview, 'month', {
            currency: 'USD',
            value: 200,
        });
        expect(mocks.push).not.toHaveBeenCalled();
    });

    it('sends a member billed outside Stripe to their subscription settings', () => {
        mocks.auth = {
            status: 'Authenticated',
            user: { ...member(SubscriptionTier.Lecture), paymentInfo: { customerId: 'WIX' } },
        };
        render(<SenseiReviewPage />);

        fireEvent.click(joinButton());

        expect(mocks.push).toHaveBeenCalledWith('/profile/edit#subscription');
        expect(mocks.onSubscribe).not.toHaveBeenCalled();
    });

    it('tells a Sensei Review member they are in and links to their team', () => {
        mocks.auth = {
            status: 'Authenticated',
            user: member(SubscriptionTier.GameReview, true),
        };
        render(<SenseiReviewPage />);

        expect(screen.queryByRole('button', { name: /Join Sensei Review/ })).toBeNull();
        expect(screen.getAllByText(/already on Sensei Review/).length).toBeGreaterThan(0);
        for (const link of screen.getAllByRole('link', { name: 'Go to your review team' })) {
            expect(link.getAttribute('href')).toBe('/profile?view=classes');
        }
    });
});

describe('How it works', () => {
    function howItWorks() {
        render(<SenseiReviewPage />);
        return screen.getByRole('region', { name: /How a week on a review team runs/i });
    }

    it('runs the week as seven rounds, with your turn as the main event', () => {
        const section = howItWorks();
        const rounds = within(section).getAllByRole('listitem');

        expect(rounds).toHaveLength(7);
        expect(rounds.map((r) => within(r).getByRole('heading').textContent)).toEqual([
            'You join',
            'Staff place you on a review team',
            'Your team meets every week',
            'Your turn',
            'Spar with your teammates',
            'Follow your training plan',
            'Watch every review call',
        ]);
        expect(rounds[3].textContent).toMatch(/Main event/i);
        expect(rounds.filter((r) => /Main event/i.test(r.textContent ?? ''))).toHaveLength(1);
    });

    it('states the review queue honestly, with no number of weeks to your turn', () => {
        const text = howItWorks().textContent ?? '';

        expect(text).toMatch(/next member who is not paused is up/i);
        expect(text).toMatch(/pause your spot/i);
        expect(text).not.toMatch(/\d+\s*weeks?[^.]*turn|turn[^.]*\d+\s*weeks?/i);
        expect(text).not.toMatch(/first turn|leads your team|your sensei/i);
    });

    it('says teammates set up their own sparring', () => {
        const text = howItWorks().textContent ?? '';

        expect(text).toMatch(/set the games up yourselves/i);
        expect(text).not.toMatch(/we match|matched with|assign(ed)? (you )?a partner/i);
    });
});

describe('site nav', () => {
    it('sells Sensei Review on this page only', () => {
        expect(signupCta('/sensei-review', 'Sign up')).toEqual({
            label: 'Join Sensei Review',
            href: '#join',
        });
        expect(signupCta('/class', 'Sign up')).toEqual({ label: 'Sign up', href: '/signup' });
    });
});

describe('page facts', () => {
    it('charges what the prices page charges', () => {
        const usd = priceDataByCurrency.USD;
        expect(SENSEI_REVIEW.price).toEqual(usd[SubscriptionTier.GameReview]);
        expect(WORKSHOPS.price).toEqual(usd[SubscriptionTier.Lecture]);
    });

    it('never promises a team choice or a private coach', () => {
        const { container } = render(<SenseiReviewPage />);
        const text = container.textContent ?? '';

        expect(text).not.toMatch(/Join Team/i);
        expect(text).not.toMatch(
            /your own coach|your private coach|your own private|1-on-1 coach|one-on-one coach|a private coach (?:for|who|that|reviews)/i,
        );
        expect(text).not.toMatch(/\d+\s*weeks?[^.]*turn|turn[^.]*\d+\s*weeks?/i);
    });
});

describe('comparison, tale of the tape', () => {
    function tape() {
        render(<SenseiReviewPage />);
        return screen.getByRole('table', { name: /tale of the tape/i });
    }

    function cell(table: HTMLElement, rowLabel: RegExp, corner: string) {
        const corners = within(table)
            .getAllByRole('columnheader')
            .map((th) => th.textContent ?? '');
        const column = corners.findIndex((name) => name.includes(corner));
        const row = within(table).getByRole('rowheader', { name: rowLabel }).closest('tr');
        return within(row as HTMLElement).getAllByRole('cell')[column - 1];
    }

    it('puts videos, a GM by the hour and Sensei Review in three corners', () => {
        const table = tape();
        const corners = within(table).getAllByRole('columnheader');

        expect(corners.map((th) => th.textContent)).toEqual([
            expect.anything(),
            expect.stringContaining('YouTube videos'),
            expect.stringContaining('Private coach'),
            expect.stringContaining('Sensei Review'),
        ]);
        expect(within(table).getAllByRole('rowheader').length).toBeGreaterThanOrEqual(5);
        expect(within(table).getAllByRole('rowheader').length).toBeLessThanOrEqual(6);
    });

    it('prices one GM hour against a month of Sensei Review', () => {
        const table = tape();

        expect(cell(table, /price/i, 'Private coach').textContent).toMatch(/\$150-200/);
        expect(cell(table, /price/i, 'Sensei Review').textContent).toMatch(/\$200 a month/);
    });

    it('lets private lessons win the row where the hour is all yours', () => {
        const table = tape();

        expect(cell(table, /hour is all yours/i, 'Private coach').textContent).toMatch(/wins/i);
        expect(cell(table, /hour is all yours/i, 'Sensei Review').textContent).not.toMatch(/wins/i);
    });

    it('names what a team adds', () => {
        const table = tape();

        for (const label of [/players at your level/i, /accountability/i, /other players/i]) {
            expect(cell(table, label, 'Sensei Review').textContent).toMatch(/wins/i);
        }
    });

    it('keeps every row honest', () => {
        const text = COMPARISON.rows
            .flatMap((row) => [row.label, ...Object.values(row.cells)])
            .join(' ');

        expect(text).not.toMatch(/your own|1-on-1|rating gain|\d+\s*points?/i);
        expect(text).not.toMatch(/—|!/);
    });
});

describe('teams', () => {
    function teamsSection() {
        render(<SenseiReviewPage />);
        return within(screen.getByRole('region', { name: /review teams/i }));
    }

    it('bills all six review teams with the /class rating bands', () => {
        const section = teamsSection();

        for (const team of REVIEW_TEAMS) {
            const card = within(section.getByRole('listitem', { name: `Team ${team.name}` }));
            expect(card.getByText(team.band, { exact: false })).toBeTruthy();
            expect(card.getByRole('img', { name: new RegExp(team.name) })).toBeTruthy();
            expect(card.getByText(/Wikimedia Commons/)).toBeTruthy();
        }
        expect(section.getAllByRole('listitem', { name: /^Team / })).toHaveLength(6);
    });

    it('says staff place you by cohort, about ten players, a private Discord channel', () => {
        const section = teamsSection();

        expect(section.getByText(/staff place you/i)).toBeTruthy();
        expect(section.getByText(/cohort/i)).toBeTruthy();
        expect(section.getAllByText(/about ten players/i).length).toBeGreaterThan(0);
        expect(section.getAllByText(/private Discord channel/i).length).toBeGreaterThan(0);
    });

    it('shows Anderssen and Steinitz as two teams at the same level', () => {
        const section = teamsSection();

        expect(section.getByText(/two teams at the same level/i)).toBeTruthy();
    });

    it('never lets the visitor pick a team', () => {
        const section = teamsSection();

        expect(section.queryAllByRole('button')).toHaveLength(0);
        expect(section.queryAllByRole('link')).toHaveLength(0);
    });
});

describe('schedule', () => {
    it('shows the fixed week when the calendar request fails', async () => {
        mocks.listEvents.mockRejectedValue(new Error('network down'));
        render(<SenseiReviewPage />);

        const week = within(await screen.findByRole('list', { name: 'This week' }));
        expect(screen.getByText(/live calendar did not load/)).toBeTruthy();
        for (const team of [
            'Morphy',
            'Anderssen',
            'Steinitz',
            'Lasker',
            'Capablanca',
            'Alekhine',
        ]) {
            expect(week.getByRole('button', { name: new RegExp(`Team ${team}`) })).toBeTruthy();
        }
    });

    it('shows the live week in the visitor’s time zone, and what an event is on tap', async () => {
        mocks.listEvents.mockResolvedValue([
            {
                type: 'LECTURE_TIER',
                title: 'The London System 1200+ | GM Eugene Perelshteyn',
                status: 'SCHEDULED',
                rrule: 'DTSTART:20261111T170000Z\nRRULE:FREQ=WEEKLY',
            },
            {
                type: 'GAME_REVIEW_TIER',
                title: 'Team Lasker Sensei Review',
                status: 'SCHEDULED',
                rrule: 'DTSTART:20261112T190000Z\nRRULE:FREQ=WEEKLY',
            },
        ]);
        render(<SenseiReviewPage />);

        fireEvent.click(await screen.findByRole('button', { name: /The London System/ }));

        const zone = Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ');
        expect(screen.getByText(new RegExp(zone))).toBeTruthy();
        expect(screen.queryByText(/live calendar did not load/)).toBeNull();
        const detail = screen.getByTestId('schedule-detail');
        expect(detail.textContent).toMatch(/Workshop/);
        expect(detail.textContent).toMatch(/Level 1200\+/);
        expect(detail.textContent).not.toMatch(/Perelshteyn/);

        fireEvent.click(screen.getByRole('button', { name: /Team Lasker/ }));
        expect(screen.getByTestId('schedule-detail').textContent).toMatch(
            /Team Lasker review call/,
        );
    });
});

describe('Senseis, in the corner', () => {
    const SIX = [
        'GM Jesse Kraai',
        'GM Josh Friedel',
        'GM Eugene Perelshteyn',
        'IM Kostya Kavutskiy',
        'IM Tatev Abrahamyan',
        'IM David Pruess',
    ];

    function corner() {
        render(<SenseiReviewPage />);
        return within(screen.getByRole('region', { name: /in the corner/i }));
    }

    it('shows all six senseis with their title and a portrait', () => {
        const section = corner();
        for (const name of SIX) {
            expect(section.getByRole('heading', { name })).toBeTruthy();
            expect(section.getByRole('img', { name: new RegExp(name) })).toBeTruthy();
        }
    });

    it('lists the workshops each sensei teaches on /class', () => {
        const section = corner();
        for (const name of SIX) {
            const card = within(section.getByRole('article', { name }));
            const taught = CLASS_COVERS.filter((cover) => cover.teacher === name);
            expect(taught.length).toBeGreaterThan(0);
            for (const cover of taught) {
                expect(card.getByText(cover.name)).toBeTruthy();
            }
        }
    });

    it('never says which sensei leads which team', () => {
        render(<SenseiReviewPage />);
        const text = screen.getByRole('region', { name: /in the corner/i }).textContent ?? '';
        expect(text).not.toMatch(/Morphy|Anderssen|Steinitz|Lasker|Capablanca|Alekhine/);
        expect(text).not.toMatch(/leads?\b|your sensei/i);
    });
});

describe('testimonials, FAQ and final call to action', () => {
    it('hides the testimonials until three are approved', () => {
        expect(TESTIMONIALS.filter((t) => t.approved).length).toBeLessThan(3);
        render(<SenseiReviewPage />);

        expect(screen.queryByRole('region', { name: /members say/i })).toBeNull();
    });

    it('shows approved testimonials word for word, and only those', () => {
        const [first, second, third] = TESTIMONIALS;
        render(
            <Testimonials
                quotes={[
                    { ...first, approved: true },
                    { ...second, approved: true },
                    { ...third, approved: false },
                ]}
            />,
        );
        expect(screen.queryByRole('region', { name: /members say/i })).toBeNull();
        cleanup();

        render(<Testimonials quotes={TESTIMONIALS.map((t) => ({ ...t, approved: true }))} />);
        const section = screen.getByRole('region', { name: /members say/i });
        for (const t of TESTIMONIALS) {
            expect(section.textContent).toContain(t.quote);
            expect(section.textContent).toContain(t.name);
        }
    });

    it('answers the last questions without refunds, week counts or rating gains', () => {
        render(<SenseiReviewPage />);
        const faq = screen.getByRole('region', { name: /questions/i });

        expect(faq.textContent).toMatch(/cancel anytime from your profile/i);
        expect(faq.textContent).toMatch(/end of the period you paid for/i);
        for (const question of [
            /when are the review calls/i,
            /miss a call/i,
            /how is my team chosen/i,
            /rating changes/i,
            /need to be strong/i,
            /what does the sensei look at/i,
        ]) {
            expect(screen.getByText(question)).toBeTruthy();
        }
        expect(faq.textContent).not.toMatch(/refund|money back/i);
        expect(faq.textContent).not.toMatch(/\d+\s*weeks?/i);
        expect(faq.textContent).not.toMatch(/gain|\+\d+|points/i);
    });

    it('closes with the same checkout as the hero', () => {
        mocks.auth = { status: 'Authenticated', user: member(SubscriptionTier.Free) };
        render(<SenseiReviewPage />);
        const final = screen.getByRole('region', { name: /bring your games/i });

        fireEvent.click(within(final).getByRole('button', { name: /Join Sensei Review/ }));

        expect(mocks.onSubscribe).toHaveBeenCalledWith(SubscriptionTier.GameReview, 'month', {
            currency: 'USD',
            value: 200,
        });
    });
});

function member(tier: SubscriptionTier, stripeCustomer = false) {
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

const leadMocks = vi.hoisted(() => ({ post: vi.fn(), metaLead: vi.fn() }));

vi.mock('@/api/axiosService', () => ({ axiosService: { post: leadMocks.post } }));
vi.mock('@/analytics/meta', () => ({ metaLead: leadMocks.metaLead }));

describe('sample review gate', () => {
    beforeEach(() => {
        // Keep the YouTube iframe from loading over the network in happy-dom.
        const happyDOM = (
            window as unknown as {
                happyDOM?: { settings: { disableIframePageLoading: boolean } };
            }
        ).happyDOM;
        if (happyDOM) {
            happyDOM.settings.disableIframePageLoading = true;
        }
    });

    const SAMPLE_LEAD = {
        email: 'player@example.com',
        type: 'LIVE_CLASS',
        classId: 'GAME_REVIEW',
        attribution: {},
    };

    function pressPlay() {
        fireEvent.click(screen.getByRole('button', { name: /^Play the full review/ }));
    }

    function samplePlayer() {
        return screen.queryByTitle(/sample sensei review/i);
    }

    function submitEmail(email: string) {
        fireEvent.change(screen.getByLabelText('Your email'), { target: { value: email } });
        fireEvent.click(screen.getByRole('button', { name: /Watch the review/ }));
    }

    it('takes an email alone, posts a GAME_REVIEW lead and plays the video', async () => {
        leadMocks.post.mockResolvedValue({ data: {} });
        render(<SenseiReviewPage />);

        pressPlay();
        expect(samplePlayer()).toBeNull();
        expect(screen.queryByRole('checkbox')).toBeNull();
        submitEmail('player@example.com');

        await waitFor(() => expect(samplePlayer()).toBeTruthy());
        expect(leadMocks.post).toHaveBeenCalledWith('/public/lead', SAMPLE_LEAD, {
            functionName: 'registerLead',
        });
        expect(samplePlayer()?.getAttribute('src')).toMatch(
            /^https:\/\/www\.youtube-nocookie\.com\/embed\/p98XXb2d8i4\?/,
        );
        expect(hasClassAccess()).toBe(true);
    });

    it('asks again for an email that is not valid and posts nothing', () => {
        render(<SenseiReviewPage />);

        pressPlay();
        submitEmail('not-an-email');

        expect(screen.getByText('Enter a valid email address.')).toBeTruthy();
        expect(leadMocks.post).not.toHaveBeenCalled();
        expect(samplePlayer()).toBeNull();
    });

    it('still plays the video when the lead request fails', async () => {
        leadMocks.post.mockRejectedValue(new Error('offline'));
        render(<SenseiReviewPage />);

        pressPlay();
        submitEmail('player@example.com');

        await waitFor(() => expect(samplePlayer()).toBeTruthy());
        expect(leadMocks.post).toHaveBeenCalledWith('/public/lead', SAMPLE_LEAD, {
            functionName: 'registerLead',
        });
    });

    it('lets a logged-in member skip the gate', () => {
        mocks.auth = { status: 'Authenticated', user: member(SubscriptionTier.Free) };
        render(<SenseiReviewPage />);

        pressPlay();

        expect(samplePlayer()).toBeTruthy();
        expect(screen.queryByLabelText('Your email')).toBeNull();
        expect(leadMocks.post).not.toHaveBeenCalled();
    });

    it('lets a returning visitor who unlocked it skip the gate', () => {
        grantClassAccess();
        render(<SenseiReviewPage />);

        pressPlay();

        expect(samplePlayer()).toBeTruthy();
        expect(leadMocks.post).not.toHaveBeenCalled();
    });

    it('lists the chapters and starts the video at the one picked', () => {
        grantClassAccess();
        render(<SenseiReviewPage />);

        expect(screen.getAllByRole('button', { name: /^Play from / })).toHaveLength(7);
        fireEvent.click(screen.getByRole('button', { name: /^Play from 50:59/ }));

        expect(samplePlayer()?.getAttribute('src')).toContain('start=3059');
    });
});

describe('pricing and sticky offer bar', () => {
    /** Lets a test say what is on screen: each IntersectionObserver hears about its targets. */
    let observers: { callback: IntersectionObserverCallback; targets: Element[] }[] = [];

    beforeEach(() => {
        observers = [];
        vi.stubGlobal(
            'IntersectionObserver',
            class {
                targets: Element[] = [];
                constructor(callback: IntersectionObserverCallback) {
                    observers.push({ callback, targets: this.targets });
                }
                observe(target: Element) {
                    this.targets.push(target);
                }
                unobserve() {
                    return undefined;
                }
                disconnect() {
                    this.targets.length = 0;
                }
            },
        );
    });

    /** `above`: scrolled off the top of the screen; `in`: on screen; `below`: not reached yet. */
    function scroll(id: string, where: 'above' | 'in' | 'below') {
        const target = document.getElementById(id);
        act(() => {
            for (const { callback } of observers.filter((o) =>
                o.targets.includes(target as Element),
            )) {
                const entry = {
                    target,
                    isIntersecting: where === 'in',
                    boundingClientRect: { top: where === 'above' ? -500 : 500 },
                } as unknown as IntersectionObserverEntry;
                callback([entry], {} as IntersectionObserver);
            }
        });
    }

    const card = (name: string) => screen.getByRole('article', { name });
    const bar = () => screen.queryByRole('complementary', { name: 'Sensei Review offer' });
    const shownBar = () => screen.getByRole('complementary', { name: 'Sensei Review offer' });
    const pickYearly = () => fireEvent.click(screen.getByRole('radio', { name: /Yearly/ }));

    it('switches both cards between monthly and yearly prices', () => {
        render(<SenseiReviewPage />);

        expect(within(card('Sensei Review')).getByText('$200')).toBeTruthy();
        expect(within(card('Workshops')).getByText('$75')).toBeTruthy();

        pickYearly();

        expect(within(card('Sensei Review')).getByText('$180')).toBeTruthy();
        expect(within(card('Sensei Review')).getByText(/\$2,160/)).toBeTruthy();
        expect(within(card('Workshops')).getByText('$67')).toBeTruthy();
        expect(screen.queryByText('Core')).toBeNull();
    });

    it('starts checkout for the tier of each card at the chosen interval', () => {
        mocks.auth = { status: 'Authenticated', user: member(SubscriptionTier.Free) };
        render(<SenseiReviewPage />);
        pickYearly();

        fireEvent.click(within(card('Workshops')).getByRole('button', { name: 'Join Workshops' }));
        fireEvent.click(
            within(card('Sensei Review')).getByRole('button', { name: 'Join Sensei Review' }),
        );

        expect(mocks.onSubscribe).toHaveBeenNthCalledWith(1, SubscriptionTier.Lecture, 'year', {
            currency: 'USD',
            value: 67,
        });
        expect(mocks.onSubscribe).toHaveBeenNthCalledWith(2, SubscriptionTier.GameReview, 'year', {
            currency: 'USD',
            value: 180,
        });
    });

    it('resumes Workshops checkout after a logged-out visitor signs up', async () => {
        const { unmount } = render(<SenseiReviewPage />);
        fireEvent.click(within(card('Workshops')).getByRole('button', { name: 'Join Workshops' }));
        expect(mocks.push).toHaveBeenCalledWith('/signup?redirectUri=%2Fsensei-review');
        unmount();

        mocks.auth = { status: 'Authenticated', user: member(SubscriptionTier.Free) };
        render(<SenseiReviewPage />);

        await waitFor(() =>
            expect(mocks.onSubscribe).toHaveBeenCalledWith(SubscriptionTier.Lecture, 'month', {
                currency: 'USD',
                value: 75,
            }),
        );
    });

    it('shows the sticky bar only once the hero is scrolled past', () => {
        render(<SenseiReviewPage />);
        expect(bar()).toBeNull();

        scroll(JOIN_ELEMENT_ID, 'above');

        expect(within(shownBar()).getByText(/\$200\/mo/)).toBeTruthy();
        scroll(JOIN_ELEMENT_ID, 'in');
        expect(bar()).toBeNull();
    });

    it('buys Sensei Review from the sticky bar at the chosen interval, through signup', async () => {
        const { unmount } = render(<SenseiReviewPage />);
        pickYearly();
        scroll(JOIN_ELEMENT_ID, 'above');

        fireEvent.click(within(shownBar()).getByRole('button', { name: 'Join Sensei Review' }));
        expect(mocks.push).toHaveBeenCalledWith('/signup?redirectUri=%2Fsensei-review');
        unmount();

        mocks.auth = { status: 'Authenticated', user: member(SubscriptionTier.Free) };
        render(<SenseiReviewPage />);

        await waitFor(() => expect(mocks.onSubscribe).toHaveBeenCalledTimes(1));
        expect(mocks.onSubscribe).toHaveBeenCalledWith(SubscriptionTier.GameReview, 'year', {
            currency: 'USD',
            value: 180,
        });
    });

    it('steps aside near the final call to action', () => {
        render(
            <>
                <SenseiReviewPage />
                <section id={FINAL_CTA_ELEMENT_ID} />
            </>,
        );
        scroll(JOIN_ELEMENT_ID, 'above');
        expect(bar()).not.toBeNull();

        scroll(FINAL_CTA_ELEMENT_ID, 'in');
        expect(bar()).toBeNull();
        scroll(FINAL_CTA_ELEMENT_ID, 'above');
        expect(bar()).toBeNull();
    });

    it('never shows a sale, coupon or deadline', () => {
        const { container } = render(<SenseiReviewPage />);
        pickYearly();

        expect(container.textContent).not.toMatch(
            /\bsale\b|coupon|% off|discount|deadline|ends (soon|in|on)|limited time|today only/i,
        );
    });
});

describe('analytics', () => {
    it('counts the page view and the press of play', () => {
        render(<SenseiReviewPage />);
        expect(mocks.trackEvent).toHaveBeenCalledWith('sensei_review_view', expect.anything());

        fireEvent.click(screen.getByRole('button', { name: /^Play the full review/ }));
        expect(mocks.trackEvent).toHaveBeenCalledWith(
            'sensei_review_sample',
            expect.objectContaining({ gated: true }),
        );
    });
});
