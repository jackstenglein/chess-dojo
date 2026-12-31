import { renderWithIntl } from '@/i18n/intl.test';
import { Chess } from '@jackstenglein/chess';
import { LocalizationProvider } from '@mui/x-date-pickers-pro';
import { AdapterLuxon } from '@mui/x-date-pickers-pro/AdapterLuxon';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { DateTime } from 'luxon';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AddNewGameButton, newGamePgn, parseGame } from './AddNewGame';
import { CLASSICAL_GAMES_TASK_ID } from './suggestedTasks';

const { createGame, onFailure } = vi.hoisted(() => ({
    onFailure: vi.fn(),
    createGame: vi.fn((_: { pgnText: string }) => Promise.resolve(true)),
}));
vi.mock('@/hooks/useSaveGame', () => ({
    default: () => ({
        createGame,
        request: { status: 'NOT_SENT', isLoading: () => false, onFailure, reset: vi.fn() },
    }),
}));
vi.mock('@/games/import/OnlineGameForm', () => ({ OnlineGameForm: () => null }));
vi.mock('@/auth/Auth', () => ({
    useAuth: () => ({ user: { username: 'me', displayName: 'Ann' } }),
}));

const empty = {
    white: '',
    black: '',
    tournament: '',
    date: null,
    minutes: '',
    increment: '',
};
const tags = (pgn: string) => new Chess({ pgn }).header();

const onLogManually = vi.fn();

describe('newGamePgn', () => {
    it('always has a header, as the backend rejects a PGN without any', () => {
        expect(newGamePgn(empty)).toContain('[Result "*"]');
    });

    it('fills in what is known', () => {
        const header = tags(
            newGamePgn({
                white: ' Bob "The Rook" ',
                black: 'Ann',
                tournament: 'City Open',
                date: DateTime.fromISO('2026-12-20'),
                minutes: '90',
                increment: '30',
            }),
        );
        expect(header.tags.White).toBe('Bob "The Rook"');
        expect(header.tags.Black).toBe('Ann');
        expect(header.tags.Event).toBe('City Open');
        expect(header.getRawValue('Date')).toBe('2026.12.20');
        expect(header.getRawValue('TimeControl')).toBe('5400+30');
    });

    it('leaves out the rest', () => {
        const header = tags(newGamePgn({ ...empty, increment: '30' }));
        expect(header.getRawValue('White')).toBeFalsy();
        expect(header.getRawValue('TimeControl')).toBeFalsy();
    });
});

const PGN = `[Event "Club Night"]
[White "Cat"]
[Black "Ann"]
[Date "2026.12.??"]
[TimeControl "40/7200:3600"]
[WhiteElo "1800"]
[Result "0-1"]

1. e4 { [%clk 2:00:00] } 1... e5 2. Nf3 0-1`;

describe('imported games', () => {
    it('reads what the PGN says', () => {
        expect(parseGame(PGN.replace('40/7200:3600', '5400+30').replace('??', '20'))).toMatchObject(
            {
                info: { white: 'Cat', black: 'Ann', minutes: '90', increment: '30' },
                moves: 2,
            },
        );
    });

    it('keeps moves and headers that were not changed', () => {
        const game = parseGame(PGN);
        const pgn = newGamePgn({ ...game.info, tournament: 'City Open' }, game);
        const header = tags(pgn);
        expect(header.tags).toMatchObject({ White: 'Cat', Event: 'City Open', Result: '0-1' });
        expect(header.getRawValue('Date')).toBe('2026.12.??');
        expect(header.getRawValue('TimeControl')).toBe('40/7200:3600');
        expect(pgn).toContain('Nf3');
        expect(pgn).toContain('%clk 2:00:00');
    });
});

describe('AddNewGameButton', () => {
    beforeEach(() => {
        createGame.mockClear();
        renderWithIntl(
            <LocalizationProvider dateAdapter={AdapterLuxon}>
                <AddNewGameButton
                    taskId={CLASSICAL_GAMES_TASK_ID}
                    variant='button'
                    onLogManually={onLogManually}
                />
            </LocalizationProvider>,
        );
        fireEvent.click(screen.getByTestId('add-game-button'));
        fireEvent.click(screen.getByText('Add to My Games'));
        fireEvent.change(screen.getByLabelText('Black'), { target: { value: 'Bob' } });
    });
    afterEach(cleanup);

    it('creates the game in My Games with the info', () => {
        fireEvent.click(screen.getByRole('button', { name: 'Swap colors' }));
        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
        expect(createGame).toHaveBeenCalledWith(
            expect.objectContaining({
                directory: { owner: 'me', id: 'mygames' },
            }),
        );
        expect(tags(createGame.mock.calls[0][0].pgnText).tags).toMatchObject({
            White: 'Bob',
            Black: 'Ann',
        });
    });

    it('takes both names, moving from one to the other with Enter', () => {
        const white = screen.getByLabelText('White');
        white.focus();
        fireEvent.change(white, { target: { value: 'Cat' } });
        fireEvent.keyDown(white, { key: 'Enter' });
        expect(document.activeElement).toBe(screen.getByLabelText('Black'));
        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
        const { pgnText } = createGame.mock.calls[0][0];
        expect(tags(pgnText).tags).toMatchObject({ White: 'Cat', Black: 'Bob' });
    });

    it('needs none of the info', () => {
        fireEvent.change(screen.getByLabelText('White'), { target: { value: '' } });
        fireEvent.change(screen.getByLabelText('Black'), { target: { value: '' } });
        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
        expect(createGame).toHaveBeenCalledOnce();
    });

    const paste = (pgn: string) => {
        fireEvent.click(screen.getByRole('button', { name: 'PGN' }));
        fireEvent.change(screen.getByLabelText('Paste PGN'), { target: { value: pgn } });
        fireEvent.click(screen.getByTestId('import-button'));
    };

    it('fills in the info of a pasted PGN and creates that game', async () => {
        paste(PGN);
        await screen.findByTestId('imported-game');
        expect(screen.getByLabelText<HTMLInputElement>('White').value).toBe('Cat');
        expect(screen.getByLabelText<HTMLInputElement>('Black').value).toBe('Ann');
        expect(screen.getByLabelText<HTMLInputElement>('Tournament').value).toBe('Club Night');
        fireEvent.click(screen.getByText('Next'));
        expect(createGame.mock.calls[0][0].pgnText).toContain('Nf3');
    });

    it('refuses an invalid PGN', () => {
        paste('1. e4 Qh9');
        expect(onFailure).toHaveBeenCalled();
        expect(createGame).not.toHaveBeenCalled();
    });

    it('imports several games directly', () => {
        paste(`${PGN}\n\n${PGN}`);
        expect(createGame).toHaveBeenCalledWith(
            expect.objectContaining({ directory: { owner: 'me', id: 'mygames' } }),
        );
    });
});

it('can log the task by hand instead', () => {
    renderWithIntl(
        <AddNewGameButton
            taskId={CLASSICAL_GAMES_TASK_ID}
            variant='icon'
            onLogManually={onLogManually}
        />,
    );
    fireEvent.click(screen.getByTestId('add-game-button'));
    fireEvent.click(screen.getByText('Log manually'));
    expect(onLogManually).toHaveBeenCalledOnce();
    cleanup();
});
