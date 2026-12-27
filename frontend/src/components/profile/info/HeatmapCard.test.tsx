import { User } from '@/database/user';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getBlockSize, HeatmapCard, MIN_BLOCK_SIZE } from './HeatmapCard';
import { blockId, makeUser, MAX_DATE, MIN_DATE, renderHeatmap } from './heatmapTestUtils';

const auth = vi.hoisted(() => ({
    user: undefined as User | undefined,
}));

const timeline = vi.hoisted(() => ({
    owner: 'owner',
    entries: [] as unknown[],
    onEditEntries: vi.fn(),
    onDeleteEntries: vi.fn(),
}));

vi.mock('@/auth/Auth', () => ({
    useAuth: () => ({ user: auth.user }),
}));

vi.mock('@/api/Api', () => ({
    useApi: () => ({ updateUserTimeline: vi.fn() }),
}));

vi.mock(import('@/api/userApi'), () => ({
    listUserTimeline: () => Promise.resolve({ entries: [], lastEvaluatedKey: '' }),
}));

vi.mock('@/style/useLightMode', () => ({
    useLightMode: () => true,
}));

vi.mock('@/components/profile/activity/useTimeline', () => ({
    useTimelineContext: () => timeline,
}));

vi.mock(import('./Heatmap'), async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        Heatmap: (props) => <actual.Heatmap {...props} minDate={MIN_DATE} maxDate={MAX_DATE} />,
    };
});

function mockViewport(width: number) {
    vi.spyOn(document.documentElement, 'getBoundingClientRect').mockReturnValue({
        width,
        height: 800,
        top: 0,
        left: 0,
        bottom: 800,
        right: width,
        x: 0,
        y: 0,
        toJSON: () => ({}),
    });
}

describe('getBlockSize', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('stays at the minimum until the viewport can fit larger squares', () => {
        mockViewport(0);
        expect(getBlockSize()).toBe(MIN_BLOCK_SIZE);

        mockViewport(400);
        expect(getBlockSize()).toBe(MIN_BLOCK_SIZE);
    });

    it('grows squares so a year of columns fits the viewport', () => {
        mockViewport(1446);
        expect(getBlockSize()).toBe(20);
    });
});

describe('HeatmapCard', () => {
    beforeEach(() => {
        localStorage.clear();
        auth.user = makeUser();
        timeline.owner = 'owner';
        timeline.entries = [];
    });

    afterEach(() => {
        cleanup();
        localStorage.clear();
        vi.restoreAllMocks();
    });

    function heatmapTitles() {
        return screen.getAllByText('Heatmap');
    }

    it('expands from the card background and leaves days, buttons, and popups alone', async () => {
        renderHeatmap(<HeatmapCard workGoalHistory={[]} />);

        fireEvent.mouseOver(screen.getByTestId(blockId(MAX_DATE)));
        expect(
            await screen.findByText('Nothing logged this day', {}, { timeout: 5000 }),
        ).toBeInTheDocument();

        // The day popup is modal and hides the card from the accessibility tree.
        fireEvent.click(screen.getByTestId('heatmap-settings-button'));
        fireEvent.click(screen.getByRole('checkbox', { name: 'Single Color Mode' }));
        expect(heatmapTitles()).toHaveLength(1);

        fireEvent.click(screen.getByTestId('heatmap-legend-button'));
        expect(heatmapTitles()).toHaveLength(1);

        fireEvent.click(screen.getByText('Week'));
        expect(heatmapTitles()).toHaveLength(2);

        fireEvent.click(screen.getByRole('button', { name: 'close' }));
        await waitFor(() => {
            expect(heatmapTitles()).toHaveLength(1);
        });
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    }, 7000);

    it('sizes the expanded heatmap from the viewport', async () => {
        mockViewport(1446);
        renderHeatmap(<HeatmapCard workGoalHistory={[]} />);

        fireEvent.click(screen.getByText('Week'));

        const dialog = screen.getByRole('dialog');
        await waitFor(() => {
            expect(within(dialog).getByTestId(blockId(MAX_DATE))).toHaveAttribute('width', '20');
        });
        const cardBlock = screen
            .getAllByTestId(blockId(MAX_DATE))
            .find((block) => !dialog.contains(block));
        expect(cardBlock).toHaveAttribute('width', '12');
    });
});
