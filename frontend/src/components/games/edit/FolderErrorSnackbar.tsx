'use client';

import { CreateGameResponse, isGame } from '@/api/gameApi';
import { Alert, Snackbar } from '@mui/material';
import { useCallback } from 'react';
import { useSessionStorage } from 'usehooks-ts';

const FOLDER_ERROR_KEY = 'folderError';

/**
 * Returns the current folder error and functions to change it. The error is kept in session
 * storage because saving a game usually navigates to another page.
 */
export function useFolderError() {
    const [message, setMessage] = useSessionStorage<string>(FOLDER_ERROR_KEY, '', {
        initializeWithValue: false,
    });

    /** Shows an error if the given new games could not be added to their folder. */
    const showFolderError = useCallback(
        (response: CreateGameResponse) => {
            if (!response.directoryError) {
                return;
            }
            const saved =
                isGame(response) || response.count === 1
                    ? 'Your game was saved, but it could not be added to the folder.'
                    : `Your ${response.count} games were saved, but they could not be added to the folder.`;
            setMessage(`${saved} ${response.directoryError}`);
        },
        [setMessage],
    );

    const clearFolderError = useCallback(() => setMessage(''), [setMessage]);

    return { message, showFolderError, clearFolderError };
}

/** Tells the user when new games were saved, but could not be added to their folder. */
export function FolderErrorSnackbar() {
    const { message, clearFolderError } = useFolderError();

    return (
        <Snackbar
            open={Boolean(message)}
            anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
            data-testid='folder-error-snackbar'
        >
            <Alert variant='filled' severity='warning' onClose={clearFolderError}>
                {message}
            </Alert>
        </Snackbar>
    );
}
