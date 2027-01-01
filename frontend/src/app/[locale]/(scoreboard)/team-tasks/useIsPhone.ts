import { useMediaQuery, useTheme } from '@mui/material';

/** Returns whether the screen is too narrow for the list of views beside the tasks. */
export function useIsPhone(): boolean {
    return useMediaQuery(useTheme().breakpoints.down('md'));
}
