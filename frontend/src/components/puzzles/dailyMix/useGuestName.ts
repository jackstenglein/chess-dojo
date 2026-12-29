import {
    VISITOR_NAME_LENGTH,
    visitorNameSchema,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMixName';
import { TextFieldProps } from '@mui/material';
import { SyntheticEvent, useState } from 'react';
import { getGuestName, setGuestName } from './guestSets';

/**
 * Asks someone who is not signed in for their name for the leaderboard.
 * @param onName Called once they have given one that can be listed.
 */
export function useGuestName(onName: () => void) {
    const [name, setName] = useState(getGuestName);
    const [refused, setRefused] = useState(false);
    const field: TextFieldProps = {
        fullWidth: true,
        label: 'Name for the leaderboard',
        autoComplete: 'nickname',
        error: refused,
        helperText: refused && 'Please choose another name',
        value: name,
        onChange: (e) => {
            setName(e.target.value);
            setRefused(false);
        },
        slotProps: { htmlInput: { maxLength: VISITOR_NAME_LENGTH } },
    };
    const onSubmit = (e: SyntheticEvent) => {
        e.preventDefault();
        const result = visitorNameSchema.safeParse(name);
        setRefused(!result.success);
        if (!result.success) return;
        setGuestName(result.data);
        onName();
    };
    return { field, onSubmit, blank: !name.trim() };
}
