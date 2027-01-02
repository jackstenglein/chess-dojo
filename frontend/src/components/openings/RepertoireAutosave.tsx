'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useDebounce } from '@/board/pgn/boardTools/boardButtons/StatusIcon';
import { useChess } from '@/board/pgn/PgnBoard';
import { OpeningRepertoire } from '@/database/openings';
import { Chess, EventType as ChessEventType, Event } from '@jackstenglein/chess';
import { CloudDone, CloudOff } from '@mui/icons-material';
import { Box, CircularProgress, IconButton, Tooltip } from '@mui/material';
import { useEffect, useRef, useState } from 'react';

interface RepertoireAutosaveProps {
    repertoire: OpeningRepertoire;
    /** Called after a successful autosave. */
    onSaved: (
        data: {
            repertoire: OpeningRepertoire;
            colorMoveCount: number;
            colorCap: number | null;
        },
        chess?: Chess,
    ) => void;
}

/**
 * Debounced autosave for opening repertoires — mirrors game StatusIcon:
 * chess observers → 6s debounce → PUT /openings/{owner}/{id}.
 * Dirty checks use a tree revision so each edit does not render the full PGN.
 */
export default function RepertoireAutosave({ repertoire, onSaved }: RepertoireAutosaveProps) {
    const { chess } = useChess();
    const api = useApi();
    const request = useRequest();
    const revisionRef = useRef(0);
    const savedRevisionRef = useRef(0);
    const updatedAtRef = useRef(repertoire.updatedAt);
    const saveInFlightRef = useRef(false);
    const pendingRevisionRef = useRef<number | undefined>(undefined);
    const [hasChanges, setHasChanges] = useState(false);

    useEffect(() => {
        updatedAtRef.current = repertoire.updatedAt;
    }, [repertoire.updatedAt]);

    const processSaveQueue = async () => {
        if (saveInFlightRef.current) {
            return;
        }
        saveInFlightRef.current = true;
        try {
            while (pendingRevisionRef.current !== undefined) {
                const revision = pendingRevisionRef.current;
                pendingRevisionRef.current = undefined;

                if (revision === savedRevisionRef.current) {
                    setHasChanges(revisionRef.current !== savedRevisionRef.current);
                    continue;
                }

                const pgnText = chess?.renderPgn() ?? '';
                request.onStart();
                try {
                    const resp = await api.updateOpening(repertoire.owner, repertoire.id, {
                        pgn: pgnText,
                        expectedUpdatedAt: updatedAtRef.current,
                    });
                    trackEvent(EventType.UpdateOpeningRepertoire, {
                        method: 'autosave',
                        owner: repertoire.owner,
                        id: repertoire.id,
                    });
                    updatedAtRef.current = resp.data.repertoire.updatedAt;
                    savedRevisionRef.current = revision;
                    request.onSuccess();
                    onSaved(
                        {
                            repertoire: resp.data.repertoire,
                            colorMoveCount: resp.data.colorMoveCount,
                            colorCap: resp.data.colorCap,
                        },
                        chess,
                    );
                    setHasChanges(revisionRef.current !== revision);
                } catch (err) {
                    request.onFailure(err);
                    return;
                }
            }
        } finally {
            saveInFlightRef.current = false;
        }
    };

    const onSave = () => {
        pendingRevisionRef.current = revisionRef.current;
        void processSaveQueue();
    };

    const debouncedOnSave = useDebounce(onSave);

    useEffect(() => {
        if (!chess) {
            return;
        }

        const observer = {
            types: [
                ChessEventType.NewVariation,
                ChessEventType.UpdateComment,
                ChessEventType.UpdateCommand,
                ChessEventType.UpdateNags,
                ChessEventType.Initialized,
                ChessEventType.UpdateDrawables,
                ChessEventType.DeleteMove,
                ChessEventType.DeleteBeforeMove,
                ChessEventType.PromoteVariation,
                ChessEventType.UpdateHeader,
            ],
            handler: (event: Event) => {
                if (event.type === ChessEventType.Initialized) {
                    revisionRef.current = 0;
                    savedRevisionRef.current = 0;
                    pendingRevisionRef.current = undefined;
                    setHasChanges(false);
                    return;
                }
                revisionRef.current += 1;
                setHasChanges(true);
                debouncedOnSave();
            },
        };

        chess.addObserver(observer);
        return () => chess.removeObserver(observer);
    }, [chess, debouncedOnSave]);

    return (
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
            {request.isLoading() ? (
                <Tooltip title='Saving…'>
                    <CircularProgress size={24} sx={{ mx: 1 }} />
                </Tooltip>
            ) : request.isFailure() ? (
                <Tooltip title='Failed to save — click to retry'>
                    <IconButton onClick={() => chess && onSave()}>
                        <CloudOff color='error' />
                    </IconButton>
                </Tooltip>
            ) : hasChanges ? (
                <Tooltip title='Unsaved changes (autosaving…)'>
                    <CloudOff sx={{ color: 'text.secondary', mx: 1 }} />
                </Tooltip>
            ) : (
                <Tooltip title='All changes saved'>
                    <CloudDone sx={{ color: 'text.secondary', mx: 1 }} />
                </Tooltip>
            )}
            <RequestSnackbar request={request} onCloseError={() => request.onFailure(undefined)} />
        </Box>
    );
}
