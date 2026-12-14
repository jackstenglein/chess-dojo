import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    Stack,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { CourseEditor, EditorState } from '../courseEditor';
import { findDraft, forgetDraft, keepDraft } from './draftStorage';

type Choice = 'save' | 'discard' | 'stay';

const touchTarget = { '@media (pointer: coarse)': { minHeight: 44 } };

/** Text fields commit on blur. Restore focus without scrolling. */
function commitFocusedField() {
    const field = document.activeElement;
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
    field.blur();
    field.focus({ preventScroll: true });
}

/**
 * Save only on request. Before switching drafts, ask the author about unsaved edits.
 * Keep a copy in this tab so the author can recover it after reloading.
 */
export function useManualDraft({
    editor,
    state,
    username,
    title,
}: {
    editor: CourseEditor;
    state: EditorState;
    username?: string;
    /** The open chapter's title, shown when a reloaded page offers the edits. */
    title: string;
}) {
    // Text in a field is not part of the draft until the field commits it.
    const fields = useRef(0);
    const [typing, setTyping] = useState(false);
    const countField = useCallback(() => {
        fields.current++;
        setTyping(true);
        return () => {
            fields.current--;
            setTyping(fields.current > 0);
        };
    }, []);
    const dirty = typing || state.save.status !== 'saved';

    const [recovery, setRecovery] = useState(() => {
        const kept = findDraft(username, editor.ref);
        const fit = kept && editor.checkDraft(kept.draft);
        return kept && fit !== 'unusable' ? { ...kept, changed: fit === 'changed' } : undefined;
    });
    const sync = useEffectEvent(() => {
        // Keep the offered edits until the author decides about them.
        if (recovery || !username) return;
        const draft = editor.takeDraft();
        if (draft) keepDraft(editor.ref, { username, title, draft });
        else forgetDraft(editor.ref);
    });
    useEffect(() => {
        if (!dirty) sync();
    }, [dirty, recovery]);
    useEffect(() => {
        const onPageHide = () => {
            commitFocusedField();
            sync();
        };
        // A phone can end a hidden page without another event.
        const onVisibilityChange = () => {
            if (document.visibilityState === 'hidden') sync();
        };
        window.addEventListener('pagehide', onPageHide);
        document.addEventListener('visibilitychange', onVisibilityChange);
        return () => {
            window.removeEventListener('pagehide', onPageHide);
            document.removeEventListener('visibilitychange', onVisibilityChange);
            sync();
        };
    }, []);
    useEffect(() => {
        if (!dirty) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);

    const [asking, setAsking] = useState(false);
    const decision = useRef<(choice: Choice) => void>(undefined);
    const answer = useCallback((choice: Choice) => {
        const resolve = decision.current;
        decision.current = undefined;
        setAsking(false);
        resolve?.(choice);
    }, []);
    useEffect(() => () => decision.current?.('stay'), []);
    const ask = () =>
        new Promise<Choice>((resolve) => {
            // A newer request to leave replaces the one on screen.
            decision.current?.('stay');
            decision.current = resolve;
            setAsking(true);
        });

    /** Resolve false if a field fails validation. */
    const commitFields = async () => {
        commitFocusedField();
        // React updates the count of uncommitted fields before the next microtask.
        await Promise.resolve();
        return fields.current === 0;
    };

    const [saving, setSaving] = useState(false);
    const running = useRef<Promise<boolean>>(undefined);
    const submit = async () => {
        if (!(await commitFields())) return false;
        setSaving(true);
        const { epoch } = editor.getState();
        const saved = await editor.flush();
        // A new epoch means the save merged someone else's moves. Show them before closing.
        return saved.status === 'saved' && epoch === editor.getState().epoch;
    };
    /** Resolve true once the server has every edit. Ignore another click during a save. */
    const save = async () => {
        if (running.current) return false;
        const attempt = submit().finally(() => {
            running.current = undefined;
            setSaving(false);
        });
        running.current = attempt;
        return attempt;
    };

    /** Wait for a pending save before deciding whether the author can leave. */
    const leave = async () => {
        if (running.current) return running.current;
        const committed = await commitFields();
        if (committed && editor.getState().save.status === 'saved') return true;
        switch (await ask()) {
            case 'save':
                return save();
            case 'discard':
                editor.discardDraft();
                return true;
            case 'stay':
                return false;
        }
    };

    return {
        dirty,
        saving,
        save,
        leave,
        countField,
        dialog: <LeaveDraftDialog open={asking} onAnswer={answer} />,
        recovery: recovery && {
            title: recovery.title,
            changed: recovery.changed,
            restore: () => {
                const restored = editor.restoreDraft(recovery.draft);
                if (restored) setRecovery(undefined);
                return restored;
            },
            discard: () => setRecovery(undefined),
        },
    };
}

function LeaveDraftDialog({
    open,
    onAnswer,
}: {
    open: boolean;
    onAnswer: (choice: Choice) => void;
}) {
    const t = useTranslations('study.edit.draft');
    return (
        <Dialog open={open} onClose={() => onAnswer('stay')}>
            <DialogTitle>{t('leaveTitle')}</DialogTitle>
            <DialogContent>
                <DialogContentText>{t('leaveBody')}</DialogContentText>
            </DialogContent>
            <DialogActions sx={{ flexWrap: 'wrap' }}>
                <Button onClick={() => onAnswer('stay')} sx={touchTarget}>
                    {t('stay')}
                </Button>
                <Button color='error' onClick={() => onAnswer('discard')} sx={touchTarget}>
                    {t('discard')}
                </Button>
                <Button variant='contained' onClick={() => onAnswer('save')} sx={touchTarget}>
                    {t('save')}
                </Button>
            </DialogActions>
        </Dialog>
    );
}

/** Offer to restore unsaved edits before opening the editor after a reload. */
export function RecoveredDraft({
    recovery,
    onClose,
}: {
    recovery: NonNullable<ReturnType<typeof useManualDraft>['recovery']>;
    onClose: () => void;
}) {
    const t = useTranslations('study.edit.draft');
    const tm = useTranslations('study.manage');
    const [failed, setFailed] = useState(false);
    return (
        <Stack data-testid='recovered-draft' sx={{ p: 2, gap: 1 }}>
            <Typography variant='subtitle1' component='h2'>
                {t('restoreTitle')}
            </Typography>
            <Typography variant='body2' sx={{ overflowWrap: 'anywhere' }}>
                {t('restoreBody', { title: recovery.title || tm('untitledChapter') })}
            </Typography>
            {recovery.changed && <Typography variant='body2'>{t('restoreChanged')}</Typography>}
            {failed && (
                <Typography variant='body2' color='error' role='alert'>
                    {t('restoreFailed')}
                </Typography>
            )}
            <Stack direction='row' sx={{ flexWrap: 'wrap', gap: 1 }}>
                <Button
                    variant='contained'
                    size='small'
                    disabled={failed}
                    onClick={() => setFailed(!recovery.restore())}
                    sx={touchTarget}
                >
                    {t('restore')}
                </Button>
                <Button color='error' size='small' onClick={recovery.discard} sx={touchTarget}>
                    {t('discard')}
                </Button>
                <Button size='small' onClick={onClose} sx={touchTarget}>
                    {tm('cancel')}
                </Button>
            </Stack>
        </Stack>
    );
}
