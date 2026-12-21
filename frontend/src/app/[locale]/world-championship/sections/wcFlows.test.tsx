import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BF_OFFER, CONTEST, ContestConfig, LOCK_AT_MS, Results } from '../config';
import {
    CONFIRMATION,
    FINISHED,
    FLOW,
    HERO,
    LIVE,
    NOT_AFFILIATED,
    PUZZLE,
    SCORECARD,
    THE_MATCH,
} from '../content';
import { loadEntry, Picks, saveEntry } from '../prediction';
import { WorldChampionshipPage } from '../WorldChampionshipPage';
import { BlackFriday } from './BlackFriday';
import { PickFlow } from './PickFlow';
import { Puzzle } from './Puzzle';

const mocks = vi.hoisted(() => ({
    auth: { status: 'Unauthenticated', user: undefined as object | undefined },
    push: vi.fn(),
    onSubscribe: vi.fn(),
    trackEvent: vi.fn(),
    metaLead: vi.fn(),
    post: vi.fn(),
}));

vi.mock('@/components/landing/fonts', () => {
    const font = { style: { fontFamily: 'test-font' } };
    return { anton: font, barlow: font, barlowCondensed: font };
});

vi.mock('@/components/navigation/Link', () => ({
    Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
        <a href={href}>{children}</a>
    ),
}));

// The test runner hands image imports over as plain URLs, without the sizes next/image needs.
vi.mock('next/image', () => ({
    default: ({ alt }: { alt: string }) => <span role='img' aria-label={alt} />,
}));

vi.mock('@/config', () => ({
    getConfig: () => ({ baseUrl: 'https://www.chessdojo.club' }),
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

vi.mock('@/api/axiosService', () => ({
    axiosService: { post: mocks.post },
}));

vi.mock('@/analytics/events', () => ({
    EventType: {
        WcPickStart: 'wc_pick_start',
        WcPickStep: 'wc_pick_step',
        WcPredictionSubmit: 'wc_prediction_submit',
        WcShare: 'wc_share',
        WcOfferClick: 'wc_offer_click',
    },
    trackEvent: mocks.trackEvent,
}));

vi.mock('@/analytics/meta', () => ({
    metaLead: mocks.metaLead,
}));

vi.mock('../../(scoreboard)/prices/useOnSubscribe', () => ({
    useOnSubscribe: () => ({
        request: { isLoading: () => false },
        onSubscribe: mocks.onSubscribe,
    }),
}));

const picks: Picks = {
    winner: 'sindarov',
    tiebreaks: false,
    score: '7.5-5.5',
    decisiveGames: 4,
    firstDecisiveGame: 3,
    game1Moves: 41,
};

const HOUR = 60 * 60 * 1000;

/** An error shaped like the one axios throws for a response with this status. */
function apiError(status: number) {
    return Object.assign(new Error(`Request failed with status code ${status}`), {
        isAxiosError: true,
        response: { status },
    });
}

const originalScrollIntoView = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');

beforeEach(() => {
    window.localStorage.clear();
    // Only the date is faked, so the flow's short timers and waitFor still run.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(LOCK_AT_MS - 5 * 24 * HOUR);
    vi.stubGlobal(
        'IntersectionObserver',
        class {
            observe() {
                return undefined;
            }
            disconnect() {
                return undefined;
            }
        },
    );
    Element.prototype.scrollIntoView = vi.fn();

    mocks.auth = { status: 'Unauthenticated', user: undefined };
    mocks.post.mockReset();
    mocks.post.mockResolvedValue({ data: null });
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    if (originalScrollIntoView) {
        Object.defineProperty(Element.prototype, 'scrollIntoView', originalScrollIntoView);
    }
});

async function pick(question: string, answer: string | RegExp) {
    await screen.findByRole('heading', { name: question });
    fireEvent.click(screen.getByRole('radio', { name: answer }));
}

async function answerAllPicks() {
    await pick('Who wins the match?', 'Sindarov');
    await pick('Does it go to tiebreaks?', 'Decided in the classical games');
    await pick('What is the final classical score?', /7\.5-5\.5/);
    await pick('How many classical games end with a winner?', '4');
    await pick('Which game is the first one with a winner?', '3');
    await screen.findByRole('heading', { name: 'How many moves will Game 1 last?' });
    fireEvent.click(screen.getByRole('button', { name: 'One move more' }));
    fireEvent.click(screen.getByRole('button', { name: FLOW.next }));
    await screen.findByRole('heading', { name: FLOW.email.title });
}

function fillEmail(email: string, consent: boolean) {
    fireEvent.change(screen.getByLabelText(/Your email/), { target: { value: email } });
    if (consent) {
        fireEvent.click(screen.getByRole('checkbox'));
    }
    fireEvent.click(screen.getByRole('button', { name: FLOW.email.submit }));
}

describe('PickFlow', () => {
    it('takes five picks, a tie-breaker and an email, then stores the entry', async () => {
        render(<PickFlow onClosed={vi.fn()} />);

        await answerAllPicks();
        fireEvent.change(screen.getByLabelText(/Name on your picks card/), {
            target: { value: 'Pat' },
        });
        fillEmail('player@example.com', true);

        await waitFor(() => expect(loadEntry()?.picks).toEqual(picks));
        expect(loadEntry()?.displayName).toBe('Pat');
        expect(mocks.post).toHaveBeenCalledTimes(1);
        const [url, request] = mocks.post.mock.calls[0] as [string, object];
        expect(url).toBe('/public/lead');
        expect(request).toMatchObject({
            type: 'WC_PREDICTION',
            email: 'player@example.com',
            displayName: 'Pat',
            picks,
        });
        expect(
            mocks.trackEvent.mock.calls.filter(([type]) => type === 'wc_pick_start'),
        ).toHaveLength(1);
        expect(mocks.trackEvent).toHaveBeenCalledWith('wc_pick_step', {
            step: 1,
            step_id: 'winner',
        });
        expect(mocks.trackEvent).toHaveBeenCalledWith('wc_prediction_submit', {
            winner: 'sindarov',
            score: '7.5-5.5',
        });
        expect(mocks.metaLead).toHaveBeenCalledTimes(1);
    });

    it('keeps the picks across a reload', async () => {
        const first = render(<PickFlow onClosed={vi.fn()} />);
        await pick('Who wins the match?', 'Gukesh');
        await screen.findByRole('heading', { name: 'Does it go to tiebreaks?' });
        first.unmount();

        render(<PickFlow onClosed={vi.fn()} />);
        expect(screen.getByRole('heading', { name: 'Does it go to tiebreaks?' })).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: FLOW.back }));
        const gukesh = await screen.findByRole('radio', { name: 'Gukesh' });
        expect(gukesh.getAttribute('aria-checked')).toBe('true');
    });

    it('skips the score question after a tiebreak pick and greys out impossible counts', async () => {
        render(<PickFlow onClosed={vi.fn()} />);
        await pick('Who wins the match?', 'Gukesh');
        await pick('Does it go to tiebreaks?', 'Tied 7-7, decided in tiebreaks');

        await screen.findByRole('heading', { name: 'How many classical games end with a winner?' });
        expect(screen.getByRole('radio', { name: '3' })).toBeDisabled();
        expect(screen.getByRole('radio', { name: '4' })).toBeEnabled();
        expect(screen.getByText(FLOW.greyedOut)).toBeTruthy();

        fireEvent.click(screen.getByRole('radio', { name: '0' }));
        await screen.findByRole('heading', { name: 'Which game is the first one with a winner?' });
        expect(screen.getByRole('radio', { name: 'None' })).toBeEnabled();
        expect(screen.getByRole('radio', { name: '1' })).toBeDisabled();
    });

    it('says which pick to change when an earlier answer makes a later one impossible', async () => {
        render(<PickFlow onClosed={vi.fn()} />);
        await pick('Who wins the match?', 'Sindarov');
        await pick('Does it go to tiebreaks?', 'Decided in the classical games');
        await pick('What is the final classical score?', /7\.5-6\.5/);
        await pick('How many classical games end with a winner?', '1');
        await screen.findByRole('heading', { name: 'Which game is the first one with a winner?' });

        fireEvent.click(screen.getByRole('button', { name: FLOW.back }));
        await screen.findByRole('heading', { name: 'How many classical games end with a winner?' });
        fireEvent.click(screen.getByRole('button', { name: FLOW.back }));
        await pick('What is the final classical score?', /7\.5-3\.5 or bigger/);

        const alert = await screen.findByRole('alert');
        expect(alert.textContent).toBe(
            'A 7.5-3.5 or bigger finish needs at least 4 games with a winner. Raise this number, or go back and change the score.',
        );
        expect(screen.getByRole('button', { name: FLOW.next })).toBeDisabled();
    });

    it('asks for a valid email and consent before sending anything', async () => {
        render(<PickFlow onClosed={vi.fn()} />);
        await answerAllPicks();

        fillEmail('nope', false);

        expect(screen.getByText(FLOW.email.emailError)).toBeTruthy();
        expect(screen.getByText(FLOW.email.consentError)).toBeTruthy();
        expect(mocks.post).not.toHaveBeenCalled();
        expect(loadEntry()).toBeUndefined();
    });

    it('does not claim the picks are in when they were not stored', async () => {
        mocks.post.mockRejectedValue(apiError(500));
        render(<PickFlow onClosed={vi.fn()} />);
        await answerAllPicks();

        fillEmail('player@example.com', true);

        expect((await screen.findByRole('alert')).textContent).toBe(FLOW.email.saveError);
        expect(loadEntry()).toBeUndefined();
        expect(mocks.trackEvent).not.toHaveBeenCalledWith(
            'wc_prediction_submit',
            expect.anything(),
        );
    });

    it('keeps the first entry when the email already has one', async () => {
        mocks.post.mockRejectedValue(apiError(409));
        const onClosed = vi.fn();
        render(<PickFlow onClosed={onClosed} />);
        await answerAllPicks();
        expect(screen.getByText(FLOW.email.finalNote)).toBeTruthy();

        fillEmail('player@example.com', true);

        expect((await screen.findByRole('alert')).textContent).toBe(FLOW.email.duplicateError);
        expect(loadEntry()).toBeUndefined();
        expect(onClosed).not.toHaveBeenCalled();
    });

    it('tells the page when the server says predictions have closed', async () => {
        mocks.post.mockRejectedValue(apiError(403));
        const onClosed = vi.fn();
        render(<PickFlow onClosed={onClosed} />);
        await answerAllPicks();

        fillEmail('player@example.com', true);

        await waitFor(() => expect(onClosed).toHaveBeenCalledTimes(1));
        expect(loadEntry()).toBeUndefined();
    });
});

describe('WorldChampionshipPage', () => {
    it('opens with the first question and none of the unconfirmed blocks', () => {
        render(<WorldChampionshipPage serverNow={Date.now()} />);

        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
            'Gukesh or Sindarov?Call it before Game 1.',
        );
        expect(screen.getByRole('heading', { name: 'Who wins the match?' })).toBeTruthy();
        expect(screen.getByText(HERO.sub)).toBeTruthy();
        // Once in the rules and once in the footer.
        expect(screen.getAllByText(NOT_AFFILIATED)).toHaveLength(2);
        expect(screen.getAllByRole('button', { name: HERO.cta }).length).toBeGreaterThan(0);

        expect(screen.queryByText('What you can win')).toBeNull();
        expect(screen.queryByText('What the senseis think')).toBeNull();
        expect(screen.queryByText('Black Friday')).toBeNull();
        expect(screen.queryByText('Who can enter?')).toBeNull();
        expect(document.body.textContent).not.toMatch(/NEED|TODO|undefined|\{[a-z]+\}/);
    });

    it('names the prize in the hero only once prizes are confirmed', () => {
        const config: ContestConfig = {
            ...CONTEST,
            prizes: { ...CONTEST.prizes, confirmed: true },
            headline: 'C',
        };
        render(<WorldChampionshipPage serverNow={Date.now()} config={config} />);

        expect(screen.getByRole('heading', { level: 1 }).textContent).toContain(
            'Win a year of live classes.',
        );
        expect(
            screen.getByText(/the closest entry wins a year of ChessDojo Workshops\./),
        ).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'What you can win' })).toBeTruthy();
    });

    it('falls back to headline A while a prize headline has no confirmed prize', () => {
        render(
            <WorldChampionshipPage serverNow={Date.now()} config={{ ...CONTEST, headline: 'C' }} />,
        );
        expect(screen.getByRole('heading', { level: 1 }).textContent).toContain(
            'Gukesh or Sindarov?',
        );
    });

    it('shows a returning entrant their picks and the free class', () => {
        saveEntry({ picks, displayName: 'Pat', submittedAt: new Date().toISOString() });
        render(<WorldChampionshipPage serverNow={Date.now()} />);

        expect(screen.getByRole('heading', { name: CONFIRMATION.heading })).toBeTruthy();
        const card = screen.getByTestId('picks-card');
        expect(card.textContent).toContain('Sindarov');
        expect(card.textContent).toContain('Pat');
        expect(card.textContent).toContain('www.chessdojo.club/world-championship');
        // Once after the confirmation and once under the puzzle.
        const classLinks = screen.getAllByRole('link', { name: CONFIRMATION.classInvite.cta });
        expect(classLinks.map((link) => link.getAttribute('href'))).toEqual(['/class', '/class']);
        expect(screen.queryByRole('heading', { name: 'Who wins the match?' })).toBeNull();
    });

    it('does not let an entrant change their picks', () => {
        saveEntry({ picks, displayName: 'Pat', submittedAt: new Date().toISOString() });
        render(<WorldChampionshipPage serverNow={Date.now()} />);

        expect(screen.getByText(CONFIRMATION.body).textContent).toContain('Your picks are final.');
        expect(screen.queryByRole('button', { name: 'Change my picks' })).toBeNull();
        expect(screen.queryByRole('heading', { name: 'Who wins the match?' })).toBeNull();
    });

    it('copies the page link from the picks card', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText },
        });
        saveEntry({ picks, displayName: '', submittedAt: new Date().toISOString() });
        render(<WorldChampionshipPage serverNow={Date.now()} />);

        fireEvent.click(screen.getByRole('button', { name: CONFIRMATION.copyLink }));

        await screen.findByText(CONFIRMATION.linkCopied);
        expect(writeText).toHaveBeenCalledWith(
            'https://www.chessdojo.club/world-championship?utm_source=share&utm_medium=picks_card',
        );
        expect(mocks.trackEvent).toHaveBeenCalledWith('wc_share', { method: 'copy_link' });
    });

    it('closes predictions once Game 1 has started and offers the results by email', async () => {
        vi.setSystemTime(LOCK_AT_MS + HOUR);
        render(<WorldChampionshipPage serverNow={Date.now()} />);

        expect(screen.getByRole('heading', { name: LIVE.heading })).toBeTruthy();
        expect(screen.queryByRole('heading', { name: 'Who wins the match?' })).toBeNull();
        expect(screen.queryByRole('button', { name: HERO.cta })).toBeNull();

        fireEvent.change(screen.getByLabelText(/Your email/), {
            target: { value: 'fan@example.com' },
        });
        fireEvent.click(screen.getByRole('checkbox'));
        fireEvent.click(screen.getByRole('button', { name: LIVE.submit }));

        await screen.findByText(LIVE.done);
        const [url, request] = mocks.post.mock.calls[0] as [string, object];
        expect(url).toBe('/public/lead');
        expect(request).toMatchObject({ type: 'WC_RESULTS', email: 'fan@example.com' });
    });

    it('shows an entrant their picks while the match is on', () => {
        vi.setSystemTime(LOCK_AT_MS + HOUR);
        saveEntry({ picks, displayName: 'Pat', submittedAt: new Date().toISOString() });
        render(<WorldChampionshipPage serverNow={Date.now()} />);

        expect(screen.getByText(LIVE.subWithEntry)).toBeTruthy();
        expect(screen.getByTestId('picks-card')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Change my picks' })).toBeNull();
    });

    it('shows the results and an entrant’s score once results are in', () => {
        vi.setSystemTime(LOCK_AT_MS + 20 * 24 * HOUR);
        const results: Results = {
            winner: 'gukesh',
            tiebreaks: false,
            classicalScore: '8-5',
            classicalGames: 13,
            decisiveGames: 5,
            firstDecisiveGame: 3,
            game1Moves: 38,
            winners: [{ place: '1st', name: 'A test entrant', points: 15 }],
        };
        saveEntry({ picks, displayName: 'Pat', submittedAt: new Date().toISOString() });
        render(<WorldChampionshipPage serverNow={Date.now()} config={{ ...CONTEST, results }} />);

        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
            FINISHED.heading('Gukesh'),
        );
        expect(screen.getByText('8-5')).toBeTruthy();
        expect(screen.getByText('A test entrant')).toBeTruthy();
        // Tiebreak call, score group, off by one on the count and first win: 2 + 5 + 1 + 3.
        expect(screen.getByText(FINISHED.yourScore(11))).toBeTruthy();
    });

    it('shows the Black Friday block only inside its confirmed window', () => {
        const offer = { ...BF_OFFER, confirmed: true, promoCode: 'TESTCODE' };
        vi.setSystemTime(Date.parse(offer.startsAt) + HOUR);
        const live = render(
            <WorldChampionshipPage serverNow={Date.now()} config={{ ...CONTEST, offer }} />,
        );
        expect(screen.getByRole('heading', { name: /15 months for the price of 12/ })).toBeTruthy();
        live.unmount();

        vi.setSystemTime(Date.parse(offer.endsAt) + HOUR);
        render(<WorldChampionshipPage serverNow={Date.now()} config={{ ...CONTEST, offer }} />);
        expect(screen.queryByRole('heading', { name: /15 months for the price of 12/ })).toBeNull();
    });
});

describe('BlackFriday', () => {
    const offer = { ...BF_OFFER, confirmed: true, promoCode: 'TESTCODE', option: 'B' as const };

    it('sends a logged-out buyer to sign up with the yearly plan remembered', () => {
        render(<BlackFriday offer={offer} />);

        expect(screen.getByText('Enter the code TESTCODE at checkout.')).toBeTruthy();
        expect(screen.getByText('The second year renews at the normal yearly price.')).toBeTruthy();
        fireEvent.click(screen.getByRole('radio', { name: /Core/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Choose my plan' }));

        expect(mocks.push).toHaveBeenCalledWith('/signup?redirectUri=%2Fworld-championship');
        expect(mocks.onSubscribe).not.toHaveBeenCalled();
        const pending = window.localStorage.getItem('classLanding.pendingCheckout') ?? '';
        expect(pending).toContain('BASIC');
        expect(pending).toContain('"interval":"year"');
        expect(mocks.trackEvent).toHaveBeenCalledWith('wc_offer_click', {
            placement: 'offer',
            tier: 'BASIC',
        });
    });

    it('starts yearly checkout for a logged-in buyer', () => {
        mocks.auth = { status: 'Authenticated', user: { username: 'player' } };
        render(<BlackFriday offer={offer} />);

        fireEvent.click(screen.getByRole('button', { name: 'Choose my plan' }));

        expect(mocks.onSubscribe).toHaveBeenCalledWith('LECTURE', 'year', {
            currency: 'USD',
            value: 599,
        });
    });
});

describe('the match on the page', () => {
    it('shows both players and the schedule before any pick is made', () => {
        render(<WorldChampionshipPage serverNow={Date.now()} />);

        expect(screen.getByRole('heading', { name: THE_MATCH.heading })).toBeTruthy();
        expect(
            screen.getByText('Won the 2026 Candidates unbeaten, 10 points from 14'),
        ).toBeTruthy();
        expect(screen.getByText('Beat Ding Liren in Singapore, 7.5-6.5')).toBeTruthy();
        expect(screen.getByRole('heading', { name: THE_MATCH.scheduleHeading })).toBeTruthy();
        expect(screen.getAllByLabelText(new RegExp(THE_MATCH.stripLabel))).toHaveLength(1);
        expect(screen.queryByText(SCORECARD.yourPick('Sindarov'))).toBeNull();
    });

    it('draws an entrant’s picks onto the schedule and the scoring table', () => {
        saveEntry({ picks, displayName: 'Pat', submittedAt: new Date().toISOString() });
        render(<WorldChampionshipPage serverNow={Date.now()} />);

        expect(screen.getByText(SCORECARD.yourPick('Sindarov'))).toBeTruthy();
        expect(screen.getByText(SCORECARD.yourPick('7.5-5.5'))).toBeTruthy();
        expect(screen.getByText(SCORECARD.yourPick('Game 3'))).toBeTruthy();
        // On the picks card and in the schedule section.
        const strips = screen.getAllByLabelText(
            /Over after Game 13, on December 10\. First win in Game 3, on November 26\./,
        );
        expect(strips).toHaveLength(2);
    });

    it('updates the strip inside the flow as picks come in', async () => {
        render(<PickFlow onClosed={vi.fn()} />);
        await pick('Who wins the match?', 'Gukesh');
        await pick('Does it go to tiebreaks?', 'Tied 7-7, decided in tiebreaks');

        await screen.findByLabelText(/All 14 games, then tiebreaks on December 12\./);
    });
});

describe('Puzzle', () => {
    const square = (name: string) => screen.getByRole('button', { name });
    const slow = { timeout: 9000 };

    it('starts from the position after 55.Rf2', () => {
        render(<Puzzle />);

        for (const piece of [
            'White bishop, a8',
            'White rook, f2',
            'White king, g1',
            'White pawn, g3',
            'Black bishop, e6',
            'Black king, e5',
            'Black pawn, f5',
            'Black pawn, g4',
            'Black rook, b2',
        ]) {
            expect(square(piece)).toBeTruthy();
        }
        expect(screen.getByText(PUZZLE.steps[0].prompt)).toBeTruthy();
    });

    it('accepts the two moves Gukesh played and plays the answers', async () => {
        render(<Puzzle />);

        fireEvent.click(square('Black rook, b2'));
        fireEvent.click(square('White rook, f2'));
        await screen.findByText(PUZZLE.steps[1].prompt, undefined, slow);
        expect(square('White king, f2')).toBeTruthy();

        fireEvent.click(square('Black bishop, e6'));
        fireEvent.click(square('d5'));
        await screen.findByText(PUZZLE.solved, undefined, slow);
        expect(square('Black king, d5')).toBeTruthy();
        expect(screen.queryByRole('button', { name: /bishop/ })).toBeNull();
        expect(screen.getByRole('button', { name: PUZZLE.again })).toBeTruthy();
    }, 20000);

    it('turns down another move and then gives a hint', () => {
        render(<Puzzle />);

        fireEvent.click(square('Black king, e5'));
        fireEvent.click(square('d4'));
        expect(screen.getByText(PUZZLE.wrong)).toBeTruthy();
        expect(square('Black king, e5')).toBeTruthy();

        fireEvent.click(square('Black rook, b2'));
        fireEvent.click(square('b8'));
        expect(screen.getByText(PUZZLE.steps[0].hint)).toBeTruthy();
    });

    it('can show the moves and start over', async () => {
        render(<Puzzle />);

        fireEvent.click(screen.getByRole('button', { name: PUZZLE.showMe }));
        await screen.findByText(PUZZLE.solved, undefined, slow);

        fireEvent.click(screen.getByRole('button', { name: PUZZLE.again }));
        expect(square('Black rook, b2')).toBeTruthy();
        expect(screen.getByText(PUZZLE.steps[0].prompt)).toBeTruthy();
    }, 20000);

    it('leads on to the free class', () => {
        render(<Puzzle />);
        expect(screen.getByRole('link', { name: PUZZLE.cta }).getAttribute('href')).toBe('/class');
    });
});
