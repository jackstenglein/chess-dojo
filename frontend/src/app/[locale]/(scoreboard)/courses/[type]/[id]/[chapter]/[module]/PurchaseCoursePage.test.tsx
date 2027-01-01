import { Course, CourseStatus, CourseType } from '@/database/course';
import { renderWithIntl } from '@/i18n/intl.test';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PurchaseCoursePage from './PurchaseCoursePage';

const mocks = vi.hoisted(() => ({
    onSubscribe: vi.fn(),
    request: {
        isLoading: () => false,
        status: 'NOT_SENT',
    },
}));

vi.mock('@/app/[locale]/(scoreboard)/prices/useOnSubscribe', () => ({
    useOnSubscribe: () => ({
        tier: undefined,
        request: mocks.request,
        onSubscribe: mocks.onSubscribe,
    }),
}));

vi.mock('@/api/Request', () => ({
    RequestSnackbar: () => null,
}));

vi.mock('@/components/courses/CourseRatingSummary', () => ({
    default: () => null,
}));

vi.mock('@/components/courses/CourseReviews', () => ({
    default: () => null,
}));

vi.mock('@/components/navigation/Link', () => ({
    Link: ({ href, children }: { href: string; children: ReactNode }) => (
        <a href={href}>{children}</a>
    ),
}));

vi.mock('@/translation/useTranslatedCourse', () => ({
    useTranslatedCourse: (course: Course | undefined) => course,
}));

vi.mock('./PurchaseOption', () => ({
    default: ({ purchaseOption }: { purchaseOption: { name: string } }) => (
        <div>{purchaseOption.name}</div>
    ),
}));

function course(overrides: Partial<Course> = {}): Course {
    return {
        owner: 'jesse',
        ownerDisplayName: 'GM Jesse Kraai',
        stripeId: '',
        type: CourseType.Opening,
        id: 'french',
        name: 'French Defense',
        description: 'A starter French repertoire.',
        color: 'Black',
        cohorts: ['1200-1300'],
        cohortRange: '1200-1800',
        includedTiers: [
            SubscriptionTier.Basic,
            SubscriptionTier.Lecture,
            SubscriptionTier.GameReview,
        ],
        availableForFreeUsers: true,
        purchaseOptions: [{ name: 'French Defense Starter', fullPrice: 3000, currentPrice: 3000 }],
        status: CourseStatus.Published,
        ...overrides,
    };
}

afterEach(cleanup);

beforeEach(() => {
    mocks.onSubscribe.mockReset();
});

describe('PurchaseCoursePage subscription options', () => {
    it('shows a subscription option for every included tier', () => {
        renderWithIntl(<PurchaseCoursePage course={course()} isFreeTier />);

        expect(
            screen.queryByText(
                'Subscribe below to unlock this course. Access lasts only while your subscription is active.',
            ),
        ).toBeNull();
        expect(screen.getByText('Purchase this course')).toBeTruthy();
        expect(
            screen.getByText('Permanent access to this course regardless of subscription status'),
        ).toBeTruthy();
        expect(screen.getByText('Or subscribe to unlock this course')).toBeTruthy();
        expect(
            screen.getByText('Get access to this course and everything else the Dojo offers'),
        ).toBeTruthy();
        const purchaseHeading = screen.getByText('Purchase this course');
        const subscribeHeading = screen.getByText('Or subscribe to unlock this course');
        expect(
            purchaseHeading.compareDocumentPosition(subscribeHeading) &
                Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        expect(screen.queryByText('Subscription')).toBeNull();
        expect(screen.getByText('Core')).toBeTruthy();
        expect(screen.getByText('Workshops')).toBeTruthy();
        expect(screen.getByText('Sensei Review')).toBeTruthy();
        expect(
            screen.getAllByText('Access to this course and all others included with this tier'),
        ).toHaveLength(3);
        expect(screen.queryByText('Access to French Defense while subscribed')).toBeNull();
        expect(
            screen.queryByText('Access to the other courses included with this tier'),
        ).toBeNull();
        expect(
            screen.getAllByText(
                'Access to this course lasts only while your subscription is active.',
            ),
        ).toHaveLength(3);
        expect(screen.queryByText(/You are subscribing/)).toBeNull();
        expect(screen.getByText('All opening courses')).toBeTruthy();
        expect(screen.getByText('French Defense Starter')).toBeTruthy();
    });

    it('shows only the workshop tiers listed on the course', () => {
        renderWithIntl(
            <PurchaseCoursePage
                course={course({
                    type: CourseType.Workshop,
                    includedTiers: [SubscriptionTier.Lecture, SubscriptionTier.GameReview],
                })}
                isFreeTier
            />,
        );

        expect(screen.queryByText('Core')).toBeNull();
        expect(screen.getByText('Workshops')).toBeTruthy();
        expect(screen.getByText('Sensei Review')).toBeTruthy();
    });

    it('omits the purchase heading when the course has no a la carte options', () => {
        renderWithIntl(
            <PurchaseCoursePage
                course={course({ purchaseOptions: [], availableForFreeUsers: false })}
                isFreeTier
            />,
        );

        expect(screen.queryByText('This course is only available to subscribers')).toBeNull();
        expect(screen.queryByText('Purchase this course')).toBeNull();
        expect(screen.getByText('Subscribe to unlock this course')).toBeTruthy();
        expect(
            screen.getByText('Get access to this course and everything else the Dojo offers'),
        ).toBeTruthy();
        expect(screen.queryByText('Or subscribe to unlock this course')).toBeNull();
    });

    it('hides subscription options when the course is sold separately', () => {
        renderWithIntl(
            <PurchaseCoursePage course={course({ includedTiers: [] })} isFreeTier={false} />,
        );

        expect(screen.getByText('Purchase this course')).toBeTruthy();
        expect(screen.queryByText('Or subscribe to unlock this course')).toBeNull();
        expect(screen.queryByText('Subscribe to unlock this course')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Subscribe' })).toBeNull();
        expect(screen.getByText('French Defense Starter')).toBeTruthy();
    });

    it('starts Stripe checkout for the selected tier and yearly interval', () => {
        renderWithIntl(<PurchaseCoursePage course={course()} isFreeTier />);

        fireEvent.click(screen.getAllByRole('button', { name: 'Subscribe' })[0]);

        expect(mocks.onSubscribe).toHaveBeenCalledWith(SubscriptionTier.Basic, 'year', {
            currency: 'USD',
            value: 12,
        });
    });

    it('does not start checkout from the admin preview', () => {
        renderWithIntl(<PurchaseCoursePage course={course()} preview isFreeTier={false} />);

        fireEvent.click(screen.getAllByRole('button', { name: 'Subscribe' })[0]);

        expect(mocks.onSubscribe).not.toHaveBeenCalled();
    });
});
