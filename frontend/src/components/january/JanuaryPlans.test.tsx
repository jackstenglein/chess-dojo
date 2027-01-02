import { AuthStatus } from '@/auth/Auth';
import {
    SubscriptionStatus,
    SubscriptionTier,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JanuaryPlans } from './JanuaryPlans';

const mocks = vi.hoisted(() => ({
    auth: {},
    push: vi.fn(),
    savePendingCheckout: vi.fn(),
}));

vi.mock('@/auth/Auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useAuth: () => mocks.auth,
}));
vi.mock('@/components/landing/fonts', () => {
    const font = { style: { fontFamily: 'test-font' } };
    return { anton: font, barlow: font, barlowCondensed: font };
});
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/app/[locale]/class/classLead', () => ({
    savePendingCheckout: mocks.savePendingCheckout,
}));
// Checkout itself belongs to the class page's offer section.
vi.mock('@/app/[locale]/class/sections/OfferSection', () => ({ SubscribeBridge: () => null }));
vi.mock('next/image', () => ({ default: () => null }));

function plan(tier: SubscriptionTier) {
    return within(screen.getByTestId(`january-plan-${tier}`));
}

describe('JanuaryPlans', () => {
    beforeEach(() => {
        mocks.auth = { status: AuthStatus.Unauthenticated };
    });

    afterEach(() => {
        cleanup();
        vi.clearAllMocks();
    });

    it('gives the cohort Core free in February and 50% off premium plans', () => {
        render(<JanuaryPlans mode='cohort' redirectUri='/live-classes' />);

        expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
            'Sign up on Core. Finish the Starter Plan and Core is free in February.',
        );
        const core = screen.getByTestId(`january-plan-${SubscriptionTier.Basic}`);
        expect(core).toHaveTextContent('$0for February');
        expect(core).not.toHaveTextContent('Price');
        expect(core).toHaveTextContent('if you finish the Starter Plan in January');
        expect(core).toHaveTextContent('Core is $20 / month in January');
        expect(core).toHaveTextContent('From March the regular $20 / month');
        const workshops = screen.getByTestId(`january-plan-${SubscriptionTier.Lecture}`);
        expect(workshops).not.toHaveTextContent('$745');
        expect(workshops).toHaveTextContent('50% offfor February');
        expect(workshops).not.toHaveTextContent('on a premium plan');
        expect(workshops).toHaveTextContent('if you finish the Starter Plan in January');
        expect(workshops).toHaveTextContent('The regular price is $75 / month');
        expect(screen.getByTestId(`january-plan-${SubscriptionTier.GameReview}`)).toHaveTextContent(
            'The regular price is $200 / month',
        );
        expect(screen.getByTestId('january-plans')).toHaveTextContent(
            'Sign up on Core before January 10.',
        );
    });

    it('has no billing choice for the cohort, since the January offer is monthly', () => {
        render(<JanuaryPlans mode='cohort' redirectUri='/live-classes' />);
        expect(screen.queryByRole('radio', { name: 'Yearly' })).not.toBeInTheDocument();
    });

    it('sends a cohort visitor to signup and remembers Core', () => {
        const onJoinClick = vi.fn();
        render(
            <JanuaryPlans mode='cohort' redirectUri='/live-classes' onJoinClick={onJoinClick} />,
        );

        fireEvent.click(
            plan(SubscriptionTier.Basic).getByRole('button', { name: 'Join with Core' }),
        );
        expect(onJoinClick).toHaveBeenCalledWith(
            expect.objectContaining({ tier: SubscriptionTier.Basic }),
            'month',
        );
        expect(mocks.savePendingCheckout).toHaveBeenCalledWith(SubscriptionTier.Basic, 'month');
        expect(mocks.push).toHaveBeenCalledWith('/signup?redirectUri=%2Flive-classes');
    });

    it('starts Core checkout for a signed-in free account in the cohort', () => {
        mocks.auth = {
            status: AuthStatus.Authenticated,
            user: { subscriptionStatus: SubscriptionStatus.NotSubscribed },
        };
        render(<JanuaryPlans mode='cohort' redirectUri='/live-classes' />);
        fireEvent.click(
            plan(SubscriptionTier.Basic).getByRole('button', { name: 'Join with Core' }),
        );
        expect(mocks.push).not.toHaveBeenCalled();
    });

    it('leaves February off the cards when no offer is running', () => {
        render(<JanuaryPlans mode='evergreen' redirectUri='/prices' headingLevel='h1' />);
        expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
        expect(screen.getByTestId('january-plans')).not.toHaveTextContent('February');
    });

    it('sends a visitor to sign up and remembers the plan they picked', () => {
        const onJoinClick = vi.fn();
        render(<JanuaryPlans mode='evergreen' redirectUri='/prices' onJoinClick={onJoinClick} />);

        fireEvent.click(
            plan(SubscriptionTier.Lecture).getByRole('button', { name: 'Join with Workshops' }),
        );
        expect(onJoinClick).toHaveBeenCalledWith(
            expect.objectContaining({ tier: SubscriptionTier.Lecture }),
            'year',
        );
        expect(mocks.savePendingCheckout).toHaveBeenCalledWith(SubscriptionTier.Lecture, 'year');
        expect(mocks.push).toHaveBeenCalledWith('/signup?redirectUri=%2Fprices');
    });

    it('shows a member 50% off, not $0, on the plans above their own', () => {
        mocks.auth = {
            status: AuthStatus.Authenticated,
            user: {
                subscriptionStatus: SubscriptionStatus.Subscribed,
                subscriptionTier: SubscriptionTier.Basic,
            },
        };
        render(<JanuaryPlans mode='member' redirectUri='/live-classes' />);

        expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
            'Members: move up a tier at 50% off',
        );
        expect(
            plan(SubscriptionTier.Basic).getByRole('button', { name: 'Your current plan' }),
        ).toBeDisabled();
        expect(screen.getByTestId(`january-plan-${SubscriptionTier.Basic}`)).not.toHaveTextContent(
            '50% off',
        );
        const workshops = screen.getByTestId(`january-plan-${SubscriptionTier.Lecture}`);
        expect(workshops).toHaveTextContent('50% offfor 3 months');
        expect(workshops).not.toHaveTextContent('Price');
        expect(workshops).toHaveTextContent('$37.50 / month if you log 15 hours of Dojo Work');
        expect(workshops).toHaveTextContent(
            'Claim it February 1 to February 15. Upgrading before then is at the regular $75 / month.',
        );
        expect(
            within(workshops).getByRole('button', { name: 'Upgrade now at $75 / month' }),
        ).toBeEnabled();
        expect(workshops).not.toHaveTextContent('$0');
        expect(screen.getByTestId(`january-plan-${SubscriptionTier.GameReview}`)).toHaveTextContent(
            '$100 / month if you log',
        );
        expect(screen.queryByRole('radio', { name: 'Yearly' })).not.toBeInTheDocument();
    });

    it('lets a newcomer subscribe to a premium plan now at the regular price', () => {
        render(<JanuaryPlans mode='cohort' redirectUri='/prices?redirect=%2Fcourses' />);
        fireEvent.click(
            plan(SubscriptionTier.Lecture).getByRole('button', {
                name: 'Or subscribe now at $75 / month',
            }),
        );
        expect(mocks.savePendingCheckout).toHaveBeenCalledWith(SubscriptionTier.Lecture, 'month');
        expect(mocks.push).toHaveBeenCalledWith(
            '/signup?redirectUri=%2Fprices%3Fredirect%3D%252Fcourses',
        );
    });

    it('points a signed-out member to their own offer without naming it', () => {
        render(<JanuaryPlans mode='cohort' redirectUri='/live-classes' />);
        const members = screen.getByTestId('january-plans-members');
        expect(members).toHaveTextContent('Already a member?');
        expect(members).toHaveTextContent('Members have their own January offer.');
        expect(members).not.toHaveTextContent('50%');
        fireEvent.click(within(members).getByRole('button', { name: 'Sign in to see your price' }));
        expect(mocks.push).toHaveBeenCalledWith('/signin?redirectUri=%2Flive-classes');
    });

    it('marks lower tiers as included and disabled for a Sensei Review subscriber', () => {
        mocks.auth = {
            status: AuthStatus.Authenticated,
            user: {
                subscriptionStatus: SubscriptionStatus.Subscribed,
                subscriptionTier: SubscriptionTier.GameReview,
            },
        };
        render(<JanuaryPlans mode='member' redirectUri='/prices' />);

        expect(
            plan(SubscriptionTier.Basic).getByRole('button', { name: 'Included in your plan' }),
        ).toBeDisabled();
        expect(
            plan(SubscriptionTier.Lecture).getByRole('button', { name: 'Included in your plan' }),
        ).toBeDisabled();
        expect(
            plan(SubscriptionTier.GameReview).getByRole('button', { name: 'Your current plan' }),
        ).toBeDisabled();
    });

    it('marks Core as included and keeps Sensei Review enabled for a Workshops subscriber', () => {
        mocks.auth = {
            status: AuthStatus.Authenticated,
            user: {
                subscriptionStatus: SubscriptionStatus.Subscribed,
                subscriptionTier: SubscriptionTier.Lecture,
            },
        };
        render(<JanuaryPlans mode='member' redirectUri='/prices' />);

        expect(
            plan(SubscriptionTier.Basic).getByRole('button', { name: 'Included in your plan' }),
        ).toBeDisabled();
        expect(
            plan(SubscriptionTier.Lecture).getByRole('button', { name: 'Your current plan' }),
        ).toBeDisabled();
        expect(
            plan(SubscriptionTier.GameReview).getByRole('button', {
                name: 'Upgrade now at $200 / month',
            }),
        ).toBeEnabled();
    });
});
