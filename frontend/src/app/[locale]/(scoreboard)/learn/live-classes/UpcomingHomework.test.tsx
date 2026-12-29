import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { LiveClass } from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getNextClassDate } from './liveClassUtils';
import { UpcomingHomework } from './UpcomingHomework';

const mocks = vi.hoisted(() => ({ user: undefined as object | undefined, set: vi.fn() }));

vi.mock('next-intl', () => ({
    useTranslations: () => (key: string) => key,
    useFormatter: () => ({ dateTime: (date: Date) => date.toISOString() }),
}));
vi.mock('@/auth/Auth', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('@/components/navigation/Link', () => ({
    Link: (props: ComponentProps<'a'>) => <a {...props} />,
}));
vi.mock('@/api/liveClassesApi', () => ({
    getLiveClassHomework: vi.fn(),
    setLiveClassHomework: mocks.set,
}));

const classWith = (fields: Partial<LiveClass>) =>
    ({
        id: 'class-1',
        type: SubscriptionTier.Lecture,
        recordings: [{ date: '2026-01-18' }, { date: '2026-01-10' }],
        ...fields,
    }) as LiveClass;

describe('UpcomingHomework', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: new Date('2026-01-20T12:00:00Z'), toFake: ['Date'] });
        mocks.user = undefined;
        mocks.set.mockReset();
    });
    afterEach(() => {
        cleanup();
        vi.useRealTimers();
    });

    it('shows nothing to members when there is no homework', () => {
        const { container } = render(
            <UpcomingHomework liveClass={classWith({})} onUpsell={vi.fn()} />,
        );
        expect(container.childElementCount).toBe(0);
    });

    it('shows members the homework, without the button to add it', () => {
        const upcomingHomework = [{ name: 'HW 2', date: '2026-01-25' }];
        render(<UpcomingHomework liveClass={classWith({ upcomingHomework })} onUpsell={vi.fn()} />);
        screen.getByText('HW 2');
        screen.getByText('viewHomework');
        expect(screen.queryByText('add')).toBeNull();
    });

    it('lets coaches add the homework of the next class', async () => {
        mocks.user = { username: 'coach' };
        mocks.set.mockResolvedValue({ data: { homework: { name: 'HW 2' } } });
        const coaches = [{ username: 'coach', displayName: 'Coach' }];
        render(<UpcomingHomework liveClass={classWith({ coaches })} onUpsell={vi.fn()} />);
        screen.getByText('none');
        fireEvent.click(screen.getByText('add'));
        const input = document.querySelector('input[type="file"]');
        if (!input) throw new Error('no file input');
        fireEvent.change(input, { target: { files: [new File(['[Event "?"]'], 'HW 2.pgn')] } });
        fireEvent.click(screen.getByText('save'));
        await screen.findByRole('link', { name: 'viewHomework' });
        expect(mocks.set).toHaveBeenCalledWith({
            classId: 'class-1',
            date: '2026-01-25',
            name: 'HW 2',
            pgn: '[Event "?"]',
        });
    });
});

describe('getNextClassDate', () => {
    it.each([
        ['the day of the last class', '2026-01-18', '2026-01-25'],
        ['later that week', '2026-01-20', '2026-01-25'],
        ['the day of the next class', '2026-01-25', '2026-01-25'],
        ['after a break', '2026-02-10', '2026-02-15'],
    ])('is a week or more after the last class on %s', (_, today, expected) => {
        expect(getNextClassDate(classWith({}), today)).toBe(expected);
    });

    it('is today for a class without recordings', () => {
        expect(getNextClassDate(classWith({ recordings: [] }), '2026-01-20')).toBe('2026-01-20');
    });
});
