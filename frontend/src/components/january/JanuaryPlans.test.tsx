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

    it('gives the cohort a free January and $0 for February, with the regular price as small print', () => {
        render(<JanuaryPlans mode='cohort' redirectUri='/live-classes' />);

        expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
            'The Starter Plan is free in January. Finish it and get a premium plan free for February.',
        );
        const workshops = screen.getByTestId(`january-plan-${SubscriptionTier.Lecture}`);
        expect(workshops).toHaveTextContent('$745');
        expect(workshops).toHaveTextContent('Price$0for February');
        expect(workshops).toHaveTextContent('if you finish the Starter Plan in January');
        expect(workshops).toHaveTextContent(
            'January is free. From March the regular $75 / month, only if you stay.',
        );
        expect(workshops).not.toHaveTextContent('$75/ month');
        expect(screen.getByTestId(`january-plan-${SubscriptionTier.Basic}`)).toHaveTextContent(
            'From March the regular $20 / month',
        );
        expect(screen.getByTestId(`january-plan-${SubscriptionTier.GameReview}`)).toHaveTextContent(
            'From March the regular $200 / month',
        );
        expect(screen.getByTestId('january-plans')).toHaveTextContent('No card needed in January.');
    });

    it('has no billing choice for the cohort, since January costs nothing', () => {
        render(<JanuaryPlans mode='cohort' redirectUri='/live-classes' />);
        expect(screen.queryByRole('radio', { name: 'Yearly' })).not.toBeInTheDocument();
    });

    it('sends a cohort visitor to a free signup that lands on the Starter Plan', () => {
        const onJoinClick = vi.fn();
        render(
            <JanuaryPlans mode='cohort' redirectUri='/live-classes' onJoinClick={onJoinClick} />,
        );

        fireEvent.click(plan(SubscriptionTier.Lecture).getByRole('button', { name: 'Join free' }));
        expect(onJoinClick).toHaveBeenCalledWith(
            expect.objectContaining({ tier: SubscriptionTier.Lecture }),
            'month',
        );
        expect(mocks.savePendingCheckout).not.toHaveBeenCalled();
        expect(mocks.push).toHaveBeenCalledWith('/signup?redirectUri=%2Fstarter-plan');
    });

    it('sends a signed-in free account in the cohort straight to the Starter Plan', () => {
        mocks.auth = {
            status: AuthStatus.Authenticated,
            user: { subscriptionStatus: SubscriptionStatus.NotSubscribed },
        };
        render(<JanuaryPlans mode='cohort' redirectUri='/live-classes' />);
        fireEvent.click(plan(SubscriptionTier.Basic).getByRole('button', { name: 'Join free' }));
        expect(mocks.push).toHaveBeenCalledWith('/starter-plan');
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
        expect(workshops).toHaveTextContent('Price50% offfor 3 months');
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

    it('lets a newcomer subscribe now at the regular price instead of joining free', () => {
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
});
