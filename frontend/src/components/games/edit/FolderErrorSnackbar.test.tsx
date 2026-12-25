import { CreateGameResponse } from '@/api/gameApi';
import {
    act,
    cleanup,
    fireEvent,
    render,
    renderHook,
    screen,
    waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FolderErrorSnackbar, useFolderError } from './FolderErrorSnackbar';

function response(values: object) {
    return values as CreateGameResponse;
}

describe('FolderErrorSnackbar', () => {
    beforeEach(() => sessionStorage.clear());
    afterEach(cleanup);

    it('shows nothing when the games were added to their folder', () => {
        render(<FolderErrorSnackbar />);
        const { result } = renderHook(() => useFolderError());

        act(() => result.current.showFolderError(response({ count: 3 })));

        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('shows why games were not added, until closed', async () => {
        render(<FolderErrorSnackbar />);
        const { result, unmount } = renderHook(() => useFolderError());

        act(() =>
            result.current.showFolderError(
                response({ count: 3, directoryError: 'This folder is full.' }),
            ),
        );
        // The page which saved the games is gone after navigating.
        unmount();

        expect(screen.getByRole('alert').textContent).toContain(
            'Your 3 games were saved, but they could not be added to the folder. This folder is full.',
        );

        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    });

    it('describes a single game', () => {
        render(<FolderErrorSnackbar />);
        const { result } = renderHook(() => useFolderError());

        act(() =>
            result.current.showFolderError(
                response({ id: '1', cohort: '1500-1600', directoryError: 'Full.' }),
            ),
        );

        expect(screen.getByRole('alert').textContent).toContain('Your game was saved');
    });
});
