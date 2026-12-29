import {
    SubscriptionStatus,
    SubscriptionTier,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { LiveClass } from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecordingHomework } from './RecordingHomework';

const mocks = vi.hoisted(() => ({
    user: undefined as object | undefined,
    get: vi.fn(),
    set: vi.fn(),
}));

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/auth/Auth', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('@/components/navigation/Link', () => ({
    Link: (props: ComponentProps<'a'>) => <a {...props} />,
}));
vi.mock('@/api/liveClassesApi', () => ({
    getLiveClassHomework: mocks.get,
    setLiveClassHomework: mocks.set,
}));

const recording = { date: '2026-01-18', s3Key: 'LECTURE/calc/2026-01-18' };
const withHomework = { ...recording, homework: { name: 'HW 1' } };
const liveClass = {
    id: 'class-1',
    type: SubscriptionTier.Lecture,
    recordings: [recording],
} as unknown as LiveClass;
const key = { classId: 'class-1', date: '2026-01-18' };
const onUpsell = vi.fn();

function renderHomework(user: object | undefined, rec: typeof recording) {
    mocks.user = user;
    return render(<RecordingHomework liveClass={liveClass} recording={rec} onUpsell={onUpsell} />);
}

const subscribed = (subscriptionTier: SubscriptionTier) => ({
    subscriptionStatus: SubscriptionStatus.Subscribed,
    subscriptionTier,
});

describe('RecordingHomework', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        URL.createObjectURL = vi.fn(() => 'blob:hw');
        URL.revokeObjectURL = vi.fn();
    });
    afterEach(cleanup);

    it('shows nothing when there is no homework', () => {
        renderHomework(subscribed(SubscriptionTier.Lecture), recording);
        expect(screen.queryByRole('button')).toBeNull();
    });

    it.each([
        ['signed out', undefined],
        ['Core', subscribed(SubscriptionTier.Basic)],
    ])('shows the upsell to %s users', (_, user) => {
        renderHomework(user, withHomework);
        fireEvent.click(screen.getByText('downloadHomework'));
        fireEvent.click(screen.getByText('viewHomework'));
        expect(onUpsell.mock.calls).toEqual([
            [SubscriptionTier.Lecture],
            [SubscriptionTier.Lecture],
        ]);
        expect(mocks.get).not.toHaveBeenCalled();
        expect(screen.queryByRole('link')).toBeNull();
    });

    it('links Workshops members to the homework board', () => {
        renderHomework(subscribed(SubscriptionTier.Lecture), withHomework);
        expect(screen.getByRole('link', { name: 'viewHomework' }).getAttribute('href')).toBe(
            '/learn/live-classes/class-1/homework/2026-01-18',
        );
    });

    it('downloads the PGN for Workshops members', async () => {
        mocks.get.mockResolvedValue({ data: { homework: { name: 'HW 1', pgn: '[Event "?"]' } } });
        const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue();
        renderHomework(subscribed(SubscriptionTier.Lecture), withHomework);
        fireEvent.click(screen.getByText('downloadHomework'));
        await waitFor(() => expect(click).toHaveBeenCalled());
        expect(mocks.get).toHaveBeenCalledWith(key);
        expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('HW 1.pgn');
        expect(screen.queryByText('replaceHomework')).toBeNull();
    });

    it.each([
        ['coaches of the class', 'coach', true],
        ['coaches of other classes', 'other', false],
    ])('shows the upload button to %s only', (_, username, shown) => {
        mocks.user = { username, isCoach: true };
        const coached = { ...liveClass, coaches: [{ username: 'coach', displayName: 'Coach' }] };
        render(<RecordingHomework liveClass={coached} recording={recording} onUpsell={onUpsell} />);
        expect(!!screen.queryByText('addHomework')).toBe(shown);
    });

    it('lets admins add homework, then shows its download button', async () => {
        mocks.set.mockResolvedValue({ data: { homework: { name: 'HW 1' } } });
        const { container } = renderHomework({ isAdmin: true }, recording);
        screen.getByText('addHomework');
        const input = container.querySelector('input');
        if (!input) throw new Error('no file input');
        fireEvent.change(input, { target: { files: [new File(['[Event "?"]'], 'HW 1.pgn')] } });
        await screen.findByText('downloadHomework');
        expect(mocks.set).toHaveBeenCalledWith({ ...key, name: 'HW 1', pgn: '[Event "?"]' });
    });
});
