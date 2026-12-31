import { TextField, TextFieldProps } from '@mui/material';
import { createContext, useContext, useEffect, useState } from 'react';

/** Register a field with unsaved text. Call the returned function to unregister it. */
export const DraftCounter = createContext<() => () => void>(() => () => undefined);

export function useDirtyDraft(dirty: boolean) {
    const countDraft = useContext(DraftCounter);
    useEffect(() => (dirty ? countDraft() : undefined), [dirty, countDraft]);
}

export interface FieldDraft {
    text?: string;
    change: (text?: string) => void;
}

type CommitFieldProps = Omit<TextFieldProps, 'value' | 'onChange' | 'onBlur' | 'onKeyDown'> & {
    value: string;
    fieldDraft?: FieldDraft;
    /** Return false on blur or Enter to keep the draft for correction. */
    onCommit: (value: string) => boolean;
};

/** Escape restores the latest field value, including any conflict resolution. */
export function CommitField({ value, onCommit, fieldDraft, ...props }: CommitFieldProps) {
    const [local, setLocal] = useState<string>();
    const draft = fieldDraft ? fieldDraft.text : local;
    const change = fieldDraft?.change ?? setLocal;
    const commit = () => {
        if (draft !== undefined && draft !== value && !onCommit(draft)) return;
        change(undefined);
    };

    return (
        <TextField
            {...props}
            value={draft ?? value}
            onChange={(event) =>
                change(event.target.value === value ? undefined : event.target.value)
            }
            onBlur={commit}
            onKeyDown={(event) => {
                if (event.key === 'Enter' && !props.multiline) {
                    (event.target as HTMLElement).blur();
                } else if (event.key === 'Escape' && draft !== undefined) {
                    event.stopPropagation();
                    change(undefined);
                }
            }}
        />
    );
}
