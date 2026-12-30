import { Game } from '@/database/game';
import { renderWithIntl } from '@/i18n/intl.test';
import { Chess } from '@jackstenglein/chess';
import { LocalizationProvider } from '@mui/x-date-pickers-pro';
import { AdapterLuxon } from '@mui/x-date-pickers-pro/AdapterLuxon';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LogGameButton } from './LogGameButton';

const { logPlayedGame } = vi.hoisted(() => ({ logPlayedGame: vi.fn() }));
vi.mock('./gameProgress', async (original) => ({
    ...(await original<typeof import('./gameProgress')>()),
    logPlayedGame,
}));
vi.mock('@/api/Api', () => ({ useApi: () => ({}) }));
vi.mock('@/analytics/events', () => ({ EventType: {}, trackEvent: vi.fn() }));

const CLOCKS = '1. e4 {[%clk 0:20:00]} e5 {[%clk 0:15:00]} *';

function renderButton(headers: string, moves: string) {
    renderWithIntl(
        <LocalizationProvider dateAdapter={AdapterLuxon}>
            <LogGameButton
                game={{ id: 'g' } as Game}
                chess={new Chess({ pgn: `${headers}\n\n${moves}` })}
            />
        </LocalizationProvider>,
    );
    fireEvent.click(screen.getByTestId('log-game-button'));
}

beforeEach(() => logPlayedGame.mockReset().mockResolvedValue('logged'));
afterEach(cleanup);

it('confirms the date and time before logging', async () => {
    renderButton('[Date "2026.12.20"]\n[TimeControl "1800"]', CLOCKS);
    expect(logPlayedGame).not.toHaveBeenCalled();
    expect(screen.getByRole('group', { name: 'Date' })).toHaveTextContent('12/20/2026');
    expect(screen.getByLabelText('Minutes')).toHaveValue('25');
    fireEvent.click(screen.getByRole('button', { name: 'Log' }));
    expect(await screen.findByText('Game Logged!')).toBeInTheDocument();
    expect(logPlayedGame).toHaveBeenCalledWith(expect.objectContaining({ minutes: 25 }));
    expect(screen.getByTestId('log-game-button')).toBeDisabled();
});

it('asks for the time if there are no clocks', async () => {
    renderButton('[Date "2026.12.20"]', '1. e4 e5 *');
    expect(logPlayedGame).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Log' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Minutes'), { target: { value: '90' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log' }));
    expect(await screen.findByText('Game Logged!')).toBeInTheDocument();
});

it('asks for the date if it is incomplete', () => {
    renderButton('[Date "2026.??.??"]\n[TimeControl "1800"]', CLOCKS);
    expect(logPlayedGame).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Minutes')).toHaveValue('25');
    expect(screen.getByRole('button', { name: 'Log' })).toBeDisabled();
});

it('asks before logging a second game on the same day', async () => {
    logPlayedGame.mockResolvedValueOnce('maybeLogged');
    renderButton('[Date "2026.12.20"]\n[TimeControl "1800"]', CLOCKS);
    fireEvent.click(screen.getByRole('button', { name: 'Log' }));
    expect(await screen.findByText(/already logged a game on this day/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Log' }));
    expect(await screen.findByText('Game Logged!')).toBeInTheDocument();
    expect(logPlayedGame).toHaveBeenLastCalledWith(expect.objectContaining({ force: true }));
});
