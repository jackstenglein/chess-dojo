import { Game } from '@/database/game';
import { renderWithIntl } from '@/i18n/intl.test';
import { Chess } from '@jackstenglein/chess';
import { LocalizationProvider } from '@mui/x-date-pickers-pro';
import { AdapterLuxon } from '@mui/x-date-pickers-pro/AdapterLuxon';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import GameSettings from './GameSettings';

const mocks = vi.hoisted(() => ({
    chess: null as object | null,
    updateGame: vi.fn((..._: unknown[]) => Promise.resolve({ data: { updatedAt: 'later' } })),
    updatedAtRef: { current: 'earlier' },
}));
vi.mock('@/api/Api', () => ({ useApi: () => ({ updateGame: mocks.updateGame }) }));
vi.mock('@/analytics/events', () => ({ EventType: {}, trackEvent: vi.fn() }));
vi.mock('@/auth/Auth', () => ({
    useAuth: () => ({ user: { username: 'me' } }),
    useFreeTier: () => false,
}));
vi.mock('@/hooks/useIsInMyGames', () => ({ useIsInMyGames: () => true }));
vi.mock('@/context/useGame', () => ({ default: () => ({ updatedAtRef: mocks.updatedAtRef }) }));
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({}) }));
vi.mock('@/games/view/DeleteGameButton', () => ({ default: () => null }));
vi.mock('../../../PgnBoard', () => ({ useChess: () => ({ chess: mocks.chess }) }));
vi.mock('../../../annotations/AnnotationWarnings', () => ({ default: () => null }));
vi.mock('./RequestReviewDialog', () => ({ default: () => null }));

const PGN = `[Event "Club Night"]
[White "Cat"]
[Black "Ann"]
[Date "2026.12.20"]
[TimeControl "5400+30"]
[Result "0-1"]

1. e4 e5 0-1`;

let chess: Chess;
beforeEach(() => {
    chess = new Chess({ pgn: PGN });
    mocks.chess = chess;
    mocks.updateGame.mockClear();
    const { White, Black, Date } = chess.header().valueMap();
    renderWithIntl(
        <LocalizationProvider dateAdapter={AdapterLuxon}>
            <GameSettings
                game={
                    {
                        id: 'g',
                        cohort: '1500-1600',
                        owner: 'me',
                        createdAt: '2026-12-30',
                        orientation: 'white',
                        unlisted: true,
                        pgn: PGN,
                        headers: { White, Black, Date, Result: '0-1' },
                    } as unknown as Game
                }
            />
        </LocalizationProvider>,
    );
});
afterEach(cleanup);

const saveButton = () => screen.getByRole('button', { name: 'Save Changes' });
const savedPgn = () => (mocks.updateGame.mock.calls[0][2] as { pgnText: string }).pgnText;

it('shows the same info as adding a new game, linked to both tasks', () => {
    expect(screen.getByLabelText('White', { selector: 'input[type=text]' })).toHaveValue('Cat');
    expect(screen.getByLabelText('Tournament')).toHaveValue('Club Night');
    expect(screen.getByLabelText('Time control (min)')).toHaveValue('90');
    expect(screen.getByLabelText('Increment (sec)')).toHaveValue('30');
    expect(screen.getByLabelText('Classical Games')).toBeChecked();
    expect(screen.getByLabelText('Annotate Games')).toBeChecked();
    expect(saveButton()).toBeDisabled();
});

it('saves the info and unlinks a task', async () => {
    fireEvent.change(screen.getByLabelText('Tournament'), { target: { value: 'City Open' } });
    fireEvent.click(screen.getByLabelText('Classical Games'));
    fireEvent.click(saveButton());
    await waitFor(() => expect(mocks.updateGame).toHaveBeenCalledOnce());
    expect(savedPgn()).toContain('[Event "City Open"]');
    expect(savedPgn()).toContain('[TimeControl "5400+30"]');
    expect(savedPgn()).toContain('[TrainingLog "annotate"]');
    expect(savedPgn()).toContain('[White "Cat"]');
    await waitFor(() => expect(saveButton()).toBeDisabled());
    expect(screen.getByLabelText('Classical Games')).not.toBeChecked();
    // Autosave compares this to the saved game to find changes from other tabs.
    expect(mocks.updatedAtRef.current).toBe('later');
});

it('follows headers changed elsewhere', () => {
    act(() => {
        chess.setHeader('Event', 'Winter Cup');
    });
    expect(screen.getByLabelText('Tournament')).toHaveValue('Winter Cup');
    expect(saveButton()).toBeDisabled();
});
